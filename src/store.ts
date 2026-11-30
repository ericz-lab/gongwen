/**
 * The app's records in one SQLite file under the data directory: the documents (what the form said,
 * the agent's session, the mtime of the valid draft.json last seen) and the messages of each
 * document's conversation (the person's, and the agent's reply with its steps and run state).
 * The drafts themselves are files (src/draft.ts).
 */
import { Database } from "bun:sqlite";
import type { Length, Relation } from "./kinds.ts";

/** `running`: a turn is going; `done`: the last turn ended (a draft may exist); `failed`: no draft and the last turn failed. */
export type DocStatus = "running" | "done" | "failed";

export type Doc = {
  id: string;
  title: string;
  /** The kind the form asked for (a name from src/kinds.ts) or "auto". */
  kind: string;
  /** The kind the draft says it is, once there is one. */
  draftType: string;
  issuer: string;
  recipient: string;
  relation: Relation;
  facts: string;
  length: Length;
  redhead: boolean;
  uploads: string[];
  status: DocStatus;
  sessionId: string | null;
  /** mtime (ms) of the valid draft.json last seen; 0 before the first one. */
  version: number;
  /** The person's model pick (`runtime/tier`); null: the Space's default. */
  model: string | null;
  /** The runtime the current session runs on; null: not known yet. */
  sessionRuntime: string | null;
  createdAt: number;
  updatedAt: number;
};

export type MessageStatus = "done" | "running" | "failed" | "stopped";
/** What an agent message shows, in order: its text as written and one line per tool step. */
export type Part = { k: "text" | "step"; v: string };
/** `retry`: a user message the Retry button sent (the page shows it as such, not its text). */
export type MessageKind = "text" | "retry";
export type Message = {
  id: number;
  doc: string;
  role: "user" | "agent";
  kind: MessageKind;
  text: string;
  parts: Part[];
  status: MessageStatus;
  error: string | null;
  detail: string | null;
  runId: string | null;
  lastSeq: number;
  /** On a user message: the names (in uploads/) of the files attached to it. */
  files: string[];
  /** On an agent message: the `runtime/tier` the turn was asked to run on; null: the default. */
  model: string | null;
  createdAt: number;
  finishedAt: number | null;
};

type DocRow = {
  id: string; title: string; kind: string; draft_type: string; issuer: string; recipient: string; relation: string; facts: string;
  length: string; redhead: number; uploads: string; status: string; session_id: string | null; version: number; created_at: number; updated_at: number;
  model: string | null; session_runtime: string | null;
};
type MessageRow = {
  id: number; doc: string; role: string; kind: string; text: string; steps: string; status: string; error: string | null; detail: string | null;
  run_id: string | null; last_seq: number; files: string; created_at: number; finished_at: number | null; model: string | null;
};

const docOf = (r: DocRow): Doc => ({
  id: r.id, title: r.title, kind: r.kind, draftType: r.draft_type, issuer: r.issuer, recipient: r.recipient, relation: r.relation as Relation,
  facts: r.facts, length: r.length as Length, redhead: !!r.redhead, uploads: JSON.parse(r.uploads) as string[], status: r.status as DocStatus,
  sessionId: r.session_id, version: r.version, model: r.model ?? null, sessionRuntime: r.session_runtime ?? null, createdAt: r.created_at, updatedAt: r.updated_at,
});
const messageOf = (r: MessageRow): Message => ({
  id: r.id, doc: r.doc, role: r.role as Message["role"], kind: (r.kind || "text") as MessageKind, text: r.text, parts: JSON.parse(r.steps) as Part[],
  status: r.status as MessageStatus, error: r.error, detail: r.detail, runId: r.run_id, lastSeq: r.last_seq,
  files: JSON.parse(r.files || "[]") as string[], model: r.model ?? null, createdAt: r.created_at, finishedAt: r.finished_at,
});

export type NewDoc = Pick<Doc, "id" | "title" | "kind" | "issuer" | "recipient" | "relation" | "facts" | "length" | "redhead" | "uploads"> & { model?: string | null };

/** Columns added after the first build: added in place to an older file, nothing dropped. */
const ADDED: Record<string, [string, string][]> = {
  docs: [["model", "TEXT"], ["session_runtime", "TEXT"]],
  messages: [["model", "TEXT"]],
};

export class Store {
  readonly db: Database;
  constructor(path: string, private now: () => number = Date.now) {
    this.db = new Database(path, { create: true });
    this.db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS docs (
        id TEXT PRIMARY KEY, title TEXT NOT NULL, kind TEXT NOT NULL, draft_type TEXT NOT NULL DEFAULT '',
        issuer TEXT NOT NULL, recipient TEXT NOT NULL, relation TEXT NOT NULL, facts TEXT NOT NULL, length TEXT NOT NULL,
        redhead INTEGER NOT NULL DEFAULT 0, uploads TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL,
        session_id TEXT, version INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT, doc TEXT NOT NULL REFERENCES docs(id) ON DELETE CASCADE,
        role TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'text', text TEXT NOT NULL, steps TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL,
        error TEXT, detail TEXT, run_id TEXT, last_seq INTEGER NOT NULL DEFAULT 0, files TEXT NOT NULL DEFAULT '[]',
        created_at INTEGER NOT NULL, finished_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS messages_doc ON messages(doc, id);
    `);
    for (const [table, cols] of Object.entries(ADDED)) {
      const have = new Set((this.db.query(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name));
      for (const [name, type] of cols) if (!have.has(name)) this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
    }
  }

  close() {
    this.db.close();
  }

  addDoc(d: NewDoc): Doc {
    const t = this.now();
    this.db
      .query("INSERT INTO docs (id, title, kind, issuer, recipient, relation, facts, length, redhead, uploads, status, model, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'running', ?, ?, ?)")
      .run(d.id, d.title, d.kind, d.issuer, d.recipient, d.relation, d.facts, d.length, d.redhead ? 1 : 0, JSON.stringify(d.uploads), d.model ?? null, t, t);
    return this.doc(d.id)!;
  }

  doc(id: string): Doc | null {
    const r = this.db.query("SELECT * FROM docs WHERE id = ?").get(id) as DocRow | null;
    return r ? docOf(r) : null;
  }

  /** Newest first. */
  docs(): Doc[] {
    return (this.db.query("SELECT * FROM docs ORDER BY created_at DESC, rowid DESC").all() as DocRow[]).map(docOf);
  }

  patchDoc(id: string, p: Partial<Pick<Doc, "title" | "draftType" | "status" | "sessionId" | "version" | "redhead" | "uploads" | "model" | "sessionRuntime">>): Doc {
    const sets: string[] = [];
    const vals: (string | number | null)[] = [];
    if (p.title !== undefined) sets.push("title = ?"), vals.push(p.title);
    if (p.draftType !== undefined) sets.push("draft_type = ?"), vals.push(p.draftType);
    if (p.status !== undefined) sets.push("status = ?"), vals.push(p.status);
    if (p.sessionId !== undefined) sets.push("session_id = ?"), vals.push(p.sessionId);
    if (p.version !== undefined) sets.push("version = ?"), vals.push(p.version);
    if (p.redhead !== undefined) sets.push("redhead = ?"), vals.push(p.redhead ? 1 : 0);
    if (p.uploads !== undefined) sets.push("uploads = ?"), vals.push(JSON.stringify(p.uploads));
    if (p.model !== undefined) sets.push("model = ?"), vals.push(p.model);
    if (p.sessionRuntime !== undefined) sets.push("session_runtime = ?"), vals.push(p.sessionRuntime);
    sets.push("updated_at = ?");
    vals.push(this.now());
    this.db.query(`UPDATE docs SET ${sets.join(", ")} WHERE id = ?`).run(...vals, id);
    const d = this.doc(id);
    if (!d) throw new Error(`no doc ${id}`);
    return d;
  }

  removeDoc(id: string) {
    this.db.query("DELETE FROM docs WHERE id = ?").run(id);
  }

  addMessage(m: { doc: string; role: Message["role"]; text: string; status: MessageStatus; kind?: MessageKind; files?: string[]; model?: string | null }): Message {
    const r = this.db
      .query("INSERT INTO messages (doc, role, kind, text, status, files, model, created_at, finished_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id")
      .get(m.doc, m.role, m.kind ?? "text", m.text, m.status, JSON.stringify(m.files ?? []), m.model ?? null, this.now(), m.status === "running" ? null : this.now()) as { id: number };
    return this.message(r.id)!;
  }

  message(id: number): Message | null {
    const r = this.db.query("SELECT * FROM messages WHERE id = ?").get(id) as MessageRow | null;
    return r ? messageOf(r) : null;
  }

  messages(doc: string): Message[] {
    return (this.db.query("SELECT * FROM messages WHERE doc = ? ORDER BY id").all(doc) as MessageRow[]).map(messageOf);
  }

  running(doc?: string): Message[] {
    const rows = doc
      ? this.db.query("SELECT * FROM messages WHERE status = 'running' AND doc = ? ORDER BY id").all(doc)
      : this.db.query("SELECT * FROM messages WHERE status = 'running' ORDER BY id").all();
    return (rows as MessageRow[]).map(messageOf);
  }

  patchMessage(id: number, p: Partial<Pick<Message, "text" | "parts" | "runId" | "lastSeq">>): Message {
    const sets: string[] = [];
    const vals: (string | number | null)[] = [];
    if (p.text !== undefined) sets.push("text = ?"), vals.push(p.text);
    if (p.parts !== undefined) sets.push("steps = ?"), vals.push(JSON.stringify(p.parts));
    if (p.runId !== undefined) sets.push("run_id = ?"), vals.push(p.runId);
    if (p.lastSeq !== undefined) sets.push("last_seq = ?"), vals.push(p.lastSeq);
    if (sets.length) this.db.query(`UPDATE messages SET ${sets.join(", ")} WHERE id = ?`).run(...vals, id);
    return this.message(id)!;
  }

  finishMessage(id: number, status: Exclude<MessageStatus, "running">, error?: string, detail?: string): Message {
    this.db
      .query("UPDATE messages SET status = ?, error = ?, detail = ?, finished_at = ? WHERE id = ?")
      .run(status, error ?? null, detail ? detail.slice(0, 1000) : null, this.now(), id);
    return this.message(id)!;
  }
}
