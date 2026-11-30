/**
 * The agent's output, draft.json, and the versions kept beside it. The file is checked here before
 * anything shows it: a draft that does not pass is an error the person can retry, never half shown.
 *
 *   docs/<id>/draft.json      the current draft (written by the agent, or restored from a version)
 *   docs/<id>/draft-<n>.json  earlier drafts, n = 1 the oldest; mtime = when that draft was written
 */
import { copyFile, readdir, rm, stat, utimes } from "node:fs/promises";
import { join } from "node:path";

export type BlockKind = "p" | "h1" | "h2" | "h3" | "h4";
export type Block = { kind: BlockKind; text: string };
export type Draft = {
  type: string;
  issuer: string;
  docNumber: string;
  title: string;
  recipient: string;
  body: Block[];
  attachments: string[];
  signature: string;
  date: string;
  cc: string;
  missing: string[];
  notes: string;
};

export const DRAFT_LIMITS = { blocks: 400, text: 6000, field: 300, list: 40, total: 120_000 } as const;
const KINDS = new Set<BlockKind>(["p", "h1", "h2", "h3", "h4"]);
const STRINGS = ["issuer", "docNumber", "recipient", "signature", "date", "cc", "notes"] as const;

export type Checked = { ok: true; draft: Draft } | { ok: false; error: string };

/** The shape of decision 3: required type, title and body; the other keys may be missing (empty). */
export function checkDraft(raw: unknown): Checked {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "the file is not a JSON object" };
  const o = raw as Record<string, unknown>;
  const str = (k: string, required: boolean, max: number): string | { error: string } => {
    const v = o[k];
    if (v === undefined || v === null) return required ? { error: `"${k}" is missing` } : "";
    if (typeof v !== "string") return { error: `"${k}" must be a string` };
    const s = v.trim();
    if (required && !s) return { error: `"${k}" is empty` };
    if (s.length > max) return { error: `"${k}" is longer than ${max} characters` };
    return s;
  };
  const list = (k: string): string[] | { error: string } => {
    const v = o[k];
    if (v === undefined || v === null) return [];
    if (!Array.isArray(v)) return { error: `"${k}" must be an array of strings` };
    if (v.length > DRAFT_LIMITS.list) return { error: `"${k}" has more than ${DRAFT_LIMITS.list} items` };
    const out: string[] = [];
    for (const [i, x] of v.entries()) {
      if (typeof x !== "string") return { error: `"${k}[${i}]" must be a string` };
      if (x.length > DRAFT_LIMITS.field * 2) return { error: `"${k}[${i}]" is too long` };
      if (x.trim()) out.push(x.trim());
    }
    return out;
  };
  const type = str("type", true, 40);
  if (typeof type !== "string") return { ok: false, error: type.error };
  const title = str("title", true, DRAFT_LIMITS.field);
  if (typeof title !== "string") return { ok: false, error: title.error };
  const fields: Record<string, string> = {};
  for (const k of STRINGS) {
    const v = str(k, false, k === "notes" ? 2000 : DRAFT_LIMITS.field);
    if (typeof v !== "string") return { ok: false, error: v.error };
    fields[k] = v;
  }
  if (!Array.isArray(o.body)) return { ok: false, error: `"body" must be an array of { kind, text }` };
  if (!o.body.length) return { ok: false, error: `"body" is empty` };
  if (o.body.length > DRAFT_LIMITS.blocks) return { ok: false, error: `"body" has more than ${DRAFT_LIMITS.blocks} items` };
  const body: Block[] = [];
  let total = 0;
  for (const [i, b] of (o.body as unknown[]).entries()) {
    if (!b || typeof b !== "object") return { ok: false, error: `body[${i}] must be an object { kind, text }` };
    const { kind, text } = b as { kind?: unknown; text?: unknown };
    if (typeof kind !== "string" || !KINDS.has(kind as BlockKind)) return { ok: false, error: `body[${i}].kind must be "p", "h1", "h2", "h3" or "h4"` };
    if (typeof text !== "string" || !text.trim()) return { ok: false, error: `body[${i}].text must be a non-empty string` };
    if (text.length > DRAFT_LIMITS.text) return { ok: false, error: `body[${i}].text is longer than ${DRAFT_LIMITS.text} characters` };
    total += text.length;
    body.push({ kind: kind as BlockKind, text: text.trim() });
  }
  if (total > DRAFT_LIMITS.total) return { ok: false, error: `the body is longer than ${DRAFT_LIMITS.total} characters` };
  const attachments = list("attachments");
  if (!Array.isArray(attachments)) return { ok: false, error: attachments.error };
  const missing = list("missing");
  if (!Array.isArray(missing)) return { ok: false, error: missing.error };
  return {
    ok: true,
    draft: {
      type, title, body, attachments, missing,
      issuer: fields.issuer!, docNumber: fields.docNumber!, recipient: fields.recipient!, signature: fields.signature!,
      date: fields.date!, cc: fields.cc!, notes: fields.notes!,
    },
  };
}

/** Reads and checks a draft file. `null`: there is no file. */
export async function readDraft(path: string): Promise<Checked | null> {
  const f = Bun.file(path);
  if (!(await f.exists())) return null;
  let text: string;
  try {
    text = await f.text();
  } catch {
    return null;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    return { ok: false, error: `the file is not valid JSON (${(e as Error).message.slice(0, 120)})` };
  }
  return checkDraft(raw);
}

/** mtime in ms of a file, 0 when it does not exist. */
export async function mtimeOf(path: string): Promise<number> {
  try {
    return Math.floor((await stat(path)).mtimeMs);
  } catch {
    return 0;
  }
}

export const draftPath = (dir: string) => join(dir, "draft.json");
export const versionPath = (dir: string, n: number) => join(dir, `draft-${n}.json`);

/** The version numbers on disk, ascending. */
export async function versionNumbers(dir: string): Promise<number[]> {
  let names: string[] = [];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  return names
    .map((n) => /^draft-(\d{1,5})\.json$/.exec(n))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => Number(m[1]))
    .sort((a, b) => a - b);
}

/**
 * Keeps the current draft.json as the next version (its mtime kept: "written at"). Returns the
 * version's number, or 0 when there is no draft to keep.
 */
export async function keepVersion(dir: string): Promise<number> {
  const cur = draftPath(dir);
  const at = await mtimeOf(cur);
  if (!at) return 0;
  const nums = await versionNumbers(dir);
  const n = (nums[nums.length - 1] ?? 0) + 1;
  await copyFile(cur, versionPath(dir, n));
  await utimes(versionPath(dir, n), new Date(at), new Date(at));
  return n;
}

/** Drops version n when it holds exactly what draft.json holds now (the turn changed nothing). */
export async function dropIfSame(dir: string, n: number): Promise<boolean> {
  if (!n) return false;
  const [a, b] = await Promise.all([Bun.file(versionPath(dir, n)).text().catch(() => null), Bun.file(draftPath(dir)).text().catch(() => null)]);
  if (a === null || a !== b) return false;
  await rm(versionPath(dir, n), { force: true });
  return true;
}

export type VersionInfo = { n: number; at: number; title: string; valid: boolean };

/** The versions, newest first, with the title each one carries. */
export async function listVersions(dir: string): Promise<VersionInfo[]> {
  const out: VersionInfo[] = [];
  for (const n of (await versionNumbers(dir)).reverse()) {
    const c = await readDraft(versionPath(dir, n));
    out.push({ n, at: await mtimeOf(versionPath(dir, n)), title: c && c.ok ? c.draft.title : "", valid: !!c && c.ok });
  }
  return out;
}

/** Version n back as draft.json; the draft it replaces is kept as a new version first. */
export async function restoreVersion(dir: string, n: number): Promise<number> {
  const src = versionPath(dir, n);
  const at = await mtimeOf(src);
  if (!at) return 0;
  const kept = await keepVersion(dir);
  await copyFile(src, draftPath(dir));
  // A new mtime, so the page sees a new current draft.
  const now = new Date();
  await utimes(draftPath(dir), now, now);
  return kept;
}
