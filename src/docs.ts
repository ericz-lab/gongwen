/**
 * The documents and their conversations with the drafter agent: create one from the form, send a
 * follow-up into the same session, read each run's events into its message, watch draft.json while
 * a run goes, keep the previous draft as a version, retry, restore a version, stop, delete, and
 * attach again at boot to runs that were going. Every change goes out to the page's event stream
 * through `subscribe`. Adapted from the web-slides app (src/slides.ts).
 */
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { dropIfSame, draftPath, keepVersion, listVersions, mtimeOf, readDraft, restoreVersion, versionPath, type Draft, type VersionInfo } from "./draft.ts";
import { AppError } from "./errors.ts";
import { checkModel, type DocForm, type FileIn, titleFromFacts } from "./form.ts";
import { briefMarkdown, firstMessage, followUpMessage, freshSessionMessage, repairMessage, restateMessage, type Upload } from "./prompt.ts";
import { parseEvent, SpaceError, type ModelChoices, type RunStream, type Space } from "./space.ts";
import type { Doc, Message, MessageKind, Part, Store } from "./store.ts";

export type LiveEvent = { type: "doc"; doc: Doc } | { type: "message"; message: Message } | { type: "gone"; id: string };

export const DOC_ID = /^[a-z0-9]{12}$/;
const MAX_PARTS = 400;

export function newId(): string {
  const a = "abcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => a[b % a.length]).join("");
}

/** The runtime of a `runtime/tier` pick. */
const runtimeOf = (model: string) => model.slice(0, model.indexOf("/"));

/** One turn's call: the session to continue (none: a new one), the pick, its runtime, and the message for a new session. */
type Turn = { sessionId?: string; model: string | null; runtime: string | null; restate?: () => string };

/** What the draft file says now: valid (with its mtime), invalid (why), or none. */
export type DraftState = { draft: Draft; at: number } | { error: string; at: number } | null;

export class Docs {
  private listeners = new Set<(e: LiveEvent) => void>();
  private reading = new Set<number>();
  /** Per running message: the version kept before its turn (0: none) and draft.json's mtime then. */
  private turns = new Map<number, { kept: number; before: number }>();
  readonly pending = new Set<Promise<void>>();
  private pollMs: number;
  private retryMs: number;
  private clock: () => Date;
  private modelTtlMs: number;
  private modelCache: { at: number; value: ModelChoices } | null = null;
  private modelLoad: Promise<ModelChoices & { stale?: true }> | null = null;

  constructor(
    readonly store: Store,
    readonly dataDir: string,
    readonly space: Space | null,
    readonly agent = "drafter",
    opts: { pollMs?: number; retryMs?: number; now?: () => Date; modelTtlMs?: number } = {},
  ) {
    this.modelTtlMs = opts.modelTtlMs ?? 30_000;
    this.pollMs = opts.pollMs ?? 1500;
    this.retryMs = opts.retryMs ?? 1000;
    this.clock = opts.now ?? (() => new Date());
  }

  /**
   * The drafter's model choices on this machine, as the Space lists them, kept 30 s. Without a
   * Space: none. When the Space does not answer: none, marked `stale` (the page then offers only
   * Default, and a pick is left for the Space to judge). From web-slides.
   */
  async models(): Promise<ModelChoices & { stale?: true }> {
    if (!this.space) return { options: [], defaultRuntime: null };
    const c = this.modelCache;
    if (c && Date.now() - c.at < this.modelTtlMs) return c.value;
    if (this.modelLoad) return this.modelLoad;
    const space = this.space;
    this.modelLoad = (async () => {
      try {
        const value = await space.models(this.agent);
        this.modelCache = { at: Date.now(), value };
        return value;
      } catch {
        return { options: [], defaultRuntime: null, stale: true as const };
      } finally {
        this.modelLoad = null;
      }
    })();
    return this.modelLoad;
  }

  dir(id: string): string {
    if (!DOC_ID.test(id)) throw new AppError("not_found", 404);
    return join(this.dataDir, "docs", id);
  }

  subscribe(fn: (e: LiveEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(e: LiveEvent) {
    for (const fn of this.listeners) {
      try {
        fn(e);
      } catch {
        // a closed stream
      }
    }
  }
  private emitDoc(d: Doc) {
    this.emit({ type: "doc", doc: d });
  }
  private emitMessage(m: Message) {
    this.emit({ type: "message", message: m });
  }

  must(id: string): Doc {
    const d = DOC_ID.test(id) ? this.store.doc(id) : null;
    if (!d) throw new AppError("not_found", 404);
    return d;
  }

  uploads(doc: Doc, only?: Set<string>): Upload[] {
    const dir = this.dir(doc.id);
    return doc.uploads.filter((n) => !only || only.has(n)).map((name) => ({ name, path: join(dir, "uploads", name) }));
  }

  /** The current draft, or version `n`. */
  async draft(id: string, n?: number): Promise<DraftState> {
    const dir = this.dir(id);
    const path = n ? versionPath(dir, n) : draftPath(dir);
    const c = await readDraft(path);
    if (!c) {
      if (n) throw new AppError("version_not_found", 404);
      return null;
    }
    const at = await mtimeOf(path);
    return c.ok ? { draft: c.draft, at } : { error: c.error, at };
  }

  versions(id: string): Promise<VersionInfo[]> {
    return listVersions(this.dir(id));
  }

  async create(form: DocForm): Promise<{ doc: Doc; message: Message }> {
    if (!this.space) throw new AppError("space_unavailable", 503);
    const choices = await this.models();
    checkModel(form.model, choices.options);
    const id = newId();
    const dir = join(this.dataDir, "docs", id);
    await mkdir(join(dir, "uploads"), { recursive: true });
    for (const f of form.files) await Bun.write(join(dir, "uploads", f.name), f.file);
    const doc = this.store.addDoc({
      id,
      title: titleFromFacts(form.kind, form.facts),
      kind: form.kind,
      issuer: form.issuer,
      recipient: form.recipient,
      relation: form.relation,
      facts: form.facts,
      length: form.length,
      redhead: form.redhead,
      uploads: form.files.map((f) => f.name),
      model: form.model,
    });
    const uploads = this.uploads(doc);
    await Bun.write(join(dir, "brief.md"), briefMarkdown(doc, uploads));
    this.store.addMessage({ doc: id, role: "user", text: form.facts, status: "done", files: doc.uploads });
    const reply = this.store.addMessage({ doc: id, role: "agent", text: "", status: "running", model: doc.model });
    this.emitDoc(doc);
    const m = await this.start(doc, reply, firstMessage(doc, dir, uploads, this.clock()), { model: doc.model, runtime: doc.model ? runtimeOf(doc.model) : choices.defaultRuntime });
    return { doc: this.store.doc(id)!, message: m };
  }

  /**
   * A follow-up. `model`: undefined keeps the doc's pick, null clears it (the Space's default), a
   * `runtime/tier` sets it. A session stays on the runtime it started on (the Space refuses a
   * switch), so a turn on another runtime starts a new session with a message that says again what
   * the agent needs (as web-slides does); the document itself is not touched.
   */
  async send(id: string, text: string, files: FileIn[] = [], model?: string | null): Promise<Message> {
    if (!this.space) throw new AppError("space_unavailable", 503);
    this.must(id);
    if (this.store.running(id).length) throw new AppError("busy", 409);
    const choices = await this.models();
    if (model !== undefined) checkModel(model, choices.options);
    let doc = this.must(id);
    if (this.store.running(id).length) throw new AppError("busy", 409);
    if (model !== undefined && model !== doc.model) doc = this.store.patchDoc(id, { model });
    const dir = this.dir(id);
    if (files.length) {
      await mkdir(join(dir, "uploads"), { recursive: true });
      for (const f of files) await Bun.write(join(dir, "uploads", f.name), f.file);
      doc = this.store.patchDoc(id, { uploads: [...doc.uploads, ...files.map((f) => f.name)] });
    }
    const added = this.uploads(doc, new Set(files.map((f) => f.name)));
    const d = doc;
    return this.turn(d, "text", text, files.map((f) => f.name), choices, () => followUpMessage(dir, text, added), () => freshSessionMessage(d, dir, this.uploads(d), text, d.version > 0, this.clock()));
  }

  /**
   * The Retry button after a failed turn: a draft that did not pass the check is sent back with
   * the problem; any other failure sends the last request again.
   */
  async retry(id: string): Promise<Message> {
    if (!this.space) throw new AppError("space_unavailable", 503);
    const doc = this.must(id);
    if (this.store.running(id).length) throw new AppError("busy", 409);
    const msgs = this.store.messages(id);
    const last = msgs[msgs.length - 1];
    if (!last || last.role !== "agent" || (last.status !== "failed" && last.status !== "stopped")) throw new AppError("nothing_to_retry", 409);
    const dir = this.dir(id);
    const state = await this.draft(id);
    const lastText = [...msgs].reverse().find((m) => m.role === "user" && m.kind === "text" && m !== msgs[0])?.text ?? null;
    const choices = await this.models();
    const restate = () => (state && "error" in state ? `${freshSessionMessage(doc, dir, this.uploads(doc), lastText, false, this.clock())}\n\n${repairMessage(dir, state.error)}` : freshSessionMessage(doc, dir, this.uploads(doc), lastText, doc.version > 0, this.clock()));
    return this.turn(doc, "retry", "", [], choices, () => {
      if (state && "error" in state) return repairMessage(dir, state.error);
      return lastText ? followUpMessage(dir, lastText) : restateMessage(doc, dir, this.uploads(doc), null, this.clock());
    }, restate);
  }

  /**
   * A turn after the first: into the doc's session when it is on the runtime this turn runs on
   * (the pick's, else the Space's default), otherwise a new session with `restate()`.
   */
  private async turn(doc: Doc, kind: MessageKind, text: string, files: string[], choices: ModelChoices, follow: () => string, restate: () => string): Promise<Message> {
    const user = this.store.addMessage({ doc: doc.id, role: "user", kind, text, status: "done", files });
    this.emitMessage(user);
    const reply = this.store.addMessage({ doc: doc.id, role: "agent", text: "", status: "running", model: doc.model });
    this.emitDoc(this.store.patchDoc(doc.id, { status: "running" }));
    const runtime = doc.model ? runtimeOf(doc.model) : choices.defaultRuntime;
    // A known session runtime that differs: a new session. An unknown one with an explicit pick: a new one too, to be safe.
    const fresh = !!doc.sessionId && (doc.sessionRuntime ? !!runtime && runtime !== doc.sessionRuntime : !!doc.model);
    const sessionId = fresh ? undefined : doc.sessionId ?? undefined;
    return this.start(this.store.doc(doc.id)!, reply, sessionId ? follow() : restate(), { sessionId, model: doc.model, runtime, restate });
  }

  private async start(doc: Doc, reply: Message, message: string, turn: Turn): Promise<Message> {
    this.emitMessage(reply);
    const dir = this.dir(doc.id);
    // The draft as it is now becomes a version; dropped again at the end if the turn left it unchanged.
    const before = await mtimeOf(draftPath(dir));
    const kept = await keepVersion(dir);
    this.turns.set(reply.id, { kept, before });
    const body = (msg: string, sessionId?: string) => ({ message: msg, ...(sessionId ? { sessionId } : {}), ...(turn.model ? { model: turn.model } : {}), permissionMode: "bypassPermissions" });
    let run: RunStream;
    let fresh = !turn.sessionId;
    try {
      try {
        run = await this.space!.chat(this.agent, body(message, turn.sessionId));
      } catch (e) {
        // The session is on another runtime than we knew: once more, as a new session.
        if (!(turn.sessionId && turn.restate && e instanceof SpaceError && e.status === 400 && /switch runtimes/i.test(e.message))) throw e;
        fresh = true;
        run = await this.space!.chat(this.agent, body(turn.restate()));
      }
    } catch (e) {
      this.turns.delete(reply.id);
      await dropIfSame(dir, kept);
      const busy = e instanceof SpaceError && e.status === 409;
      const done = this.store.finishMessage(reply.id, "failed", busy ? "busy" : "chat_failed", (e as Error).message);
      this.emitMessage(done);
      this.emitDoc(this.store.patchDoc(doc.id, { status: doc.version ? "done" : "failed" }));
      return done;
    }
    // A new session has no id until its init event; its runtime is known now.
    const cur = this.store.doc(doc.id);
    if (cur) {
      const p: Parameters<Store["patchDoc"]>[1] = {};
      if (fresh) {
        if (cur.sessionId) p.sessionId = null;
        if (cur.sessionRuntime !== turn.runtime) p.sessionRuntime = turn.runtime;
      } else if (!cur.sessionRuntime && turn.runtime) p.sessionRuntime = turn.runtime;
      if (Object.keys(p).length) this.emitDoc(this.store.patchDoc(doc.id, p));
    }
    const m = this.store.patchMessage(reply.id, { runId: run.runId });
    this.emitMessage(m);
    this.read(m.id, run);
    return m;
  }

  private read(id: number, first: RunStream | null) {
    if (this.reading.has(id)) return;
    this.reading.add(id);
    const p = this.consume(id, first).finally(() => {
      this.reading.delete(id);
      this.pending.delete(p);
    });
    this.pending.add(p);
  }

  /** draft.json against the doc's version: a new valid file updates version, title and type and tells the page. */
  async look(id: string): Promise<Doc | null> {
    const d = this.store.doc(id);
    if (!d) return null;
    const state = await this.draft(id).catch(() => null);
    if (!state || !("draft" in state) || state.at === d.version) return d;
    const next = this.store.patchDoc(id, { version: state.at, title: state.draft.title, draftType: state.draft.type });
    this.emitDoc(next);
    return next;
  }

  private async consume(id: number, first: RunStream | null): Promise<void> {
    const start = this.store.message(id);
    if (!start) return;
    const docId = start.doc;
    const watch = setInterval(() => void this.look(docId).catch(() => {}), this.pollMs);
    const seen = new Set<string>();
    let run = first;
    let error = "";
    let status = "";
    let ended = false;
    try {
      for (let attempt = 0; attempt < 5 && !ended; attempt++) {
        const m = this.store.message(id);
        if (!m || m.status !== "running" || !m.runId) return;
        if (!run) {
          if (attempt > 0) await Bun.sleep(this.retryMs * attempt);
          try {
            run = await this.space!.attach(this.agent, m.runId, m.lastSeq);
          } catch (e) {
            if (e instanceof SpaceError && e.status === 404) {
              // The run is gone: an error it reported before is the better reason.
              if (!error) error = "interrupted";
              break;
            }
            continue;
          }
        }
        try {
          for await (const ev of run.events) {
            const cur = this.store.message(id);
            if (!cur) return;
            const p = parseEvent(ev.data);
            const patch: Parameters<Store["patchMessage"]>[1] = {};
            if (ev.seq !== null) patch.lastSeq = ev.seq;
            if (p.session) {
              const d = this.store.doc(docId);
              if (d && d.sessionId !== p.session) this.store.patchDoc(docId, { sessionId: p.session });
            }
            let parts: Part[] | null = null;
            if (p.text) {
              parts = [...cur.parts, { k: "text", v: p.text }];
              patch.text = cur.text ? `${cur.text}\n\n${p.text}` : p.text;
            }
            if (p.step && !(p.stepId && seen.has(p.stepId))) {
              if (p.stepId) seen.add(p.stepId);
              parts = [...(parts ?? cur.parts), { k: "step", v: p.step }];
            }
            if (p.result && !cur.text && !patch.text) {
              parts = [...(parts ?? cur.parts), { k: "text", v: p.result }];
              patch.text = p.result;
            }
            if (parts) patch.parts = parts.slice(-MAX_PARTS);
            if (p.error) {
              error = p.error;
              status = p.status ?? status;
            }
            if (p.done) ended = true;
            const keys = Object.keys(patch);
            if (keys.length === 1 && keys[0] === "lastSeq") this.store.patchMessage(id, patch);
            else if (keys.length) this.emitMessage(this.store.patchMessage(id, patch));
          }
        } catch {
          // the stream broke; attach again below
        }
        run = null;
      }
    } finally {
      clearInterval(watch);
    }
    await this.finish(id, { ended, error, status });
  }

  /**
   * The end of a turn. The draft decides first: a turn that wrote a valid new draft.json succeeded,
   * whatever the last event said (Codex can report "stream ended without turn.completed" after the
   * agent finished). A changed draft that does not pass the check is `draft_invalid` (Retry sends
   * the problem back). A clean end with no new draft is a reply (an answer or the one question the
   * agent may ask). A stop is a stop.
   */
  private async finish(id: number, r: { ended: boolean; error: string; status: string }) {
    const m = this.store.message(id);
    if (!m || m.status !== "running") return;
    const docId = m.doc;
    const dir = this.dir(docId);
    // After a restart the turn's record is gone: the newest version is the one kept at its start
    // (keepVersion keeps the draft's mtime), and none means there was no draft before the turn.
    let t = this.turns.get(id);
    this.turns.delete(id);
    if (!t) {
      const newest = (await listVersions(dir))[0];
      t = newest ? { kept: newest.n, before: newest.at } : { kept: 0, before: 0 };
    }
    const doc = (await this.look(docId)) ?? this.store.doc(docId);
    if (!doc) return;
    const state = await this.draft(docId).catch(() => null);
    const changed = !!state && state.at !== t.before;
    if (t.kept) await dropIfSame(dir, t.kept);
    let done: Message;
    if (r.status === "stopped") done = this.store.finishMessage(id, "stopped");
    else if (changed && state && "draft" in state) done = this.store.finishMessage(id, "done");
    else if (changed && state && "error" in state) done = this.store.finishMessage(id, "failed", "draft_invalid", state.error);
    else if (r.ended && !r.error) done = this.store.finishMessage(id, "done");
    else if (r.error === "interrupted") done = this.store.finishMessage(id, "failed", "interrupted");
    else done = this.store.finishMessage(id, "failed", "chat_failed", r.error || "the event stream closed before the run ended");
    this.emitMessage(done);
    const now = this.store.doc(docId);
    if (now) this.emitDoc(this.store.patchDoc(docId, { status: now.version || done.status === "done" ? "done" : "failed" }));
  }

  /** At boot: attach again to the runs that were going when the process stopped. */
  resume(): number {
    let n = 0;
    for (const m of this.store.running()) {
      if (!this.space || !m.runId) {
        this.emitMessage(this.store.finishMessage(m.id, "failed", this.space ? "interrupted" : "space_unavailable"));
        const d = this.store.doc(m.doc);
        if (d) this.store.patchDoc(d.id, { status: d.version ? "done" : "failed" });
        continue;
      }
      this.read(m.id, null);
      n++;
    }
    return n;
  }

  async stop(id: string): Promise<boolean> {
    this.must(id);
    const m = this.store.running(id)[0];
    if (!m) return false;
    if (this.space && m.runId) {
      try {
        await this.space.stop(this.agent, m.runId);
        return true;
      } catch {
        // the run is gone: close the message here
      }
    }
    await this.finish(m.id, { ended: false, error: "", status: "stopped" });
    return true;
  }

  async setRedhead(id: string, redhead: boolean): Promise<Doc> {
    this.must(id);
    const d = this.store.patchDoc(id, { redhead });
    this.emitDoc(d);
    return d;
  }

  /** Version n becomes the current draft; the one it replaces is kept as a new version. */
  async restore(id: string, n: number): Promise<Doc> {
    this.must(id);
    if (this.store.running(id).length) throw new AppError("busy", 409);
    const dir = this.dir(id);
    const c = await readDraft(versionPath(dir, n));
    if (!c) throw new AppError("version_not_found", 404);
    if (!c.ok) throw new AppError("draft_invalid", 409, c.error);
    await restoreVersion(dir, n);
    const d = (await this.look(id)) ?? this.must(id);
    return d;
  }

  async remove(id: string): Promise<void> {
    this.must(id);
    await this.stop(id).catch(() => false);
    this.store.removeDoc(id);
    await rm(this.dir(id), { recursive: true, force: true });
    this.emit({ type: "gone", id });
  }
}
