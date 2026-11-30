/** The new-document form and the composer, checked before anything is stored. */
import { AppError } from "./errors.ts";
import type { ModelOption } from "./space.ts";
import { ALL_KINDS, AUTO_KIND, LENGTHS, RELATIONS, type Length, type Relation } from "./kinds.ts";

export const LIMITS = {
  facts: 8_000,
  field: 120,
  message: 4_000,
  files: 6,
  fileBytes: 2 * 1024 * 1024,
  totalBytes: 6 * 1024 * 1024,
} as const;

const TEXT_EXT = new Set([".txt", ".md", ".markdown"]);

export type FileIn = { name: string; file: File };
export type DocForm = {
  kind: string;
  issuer: string;
  recipient: string;
  relation: Relation;
  facts: string;
  length: Length;
  redhead: boolean;
  files: FileIn[];
  /** The person's pick, `runtime/tier`; null: the Space's default. */
  model: string | null;
};

/** A model pick: `runtime/tier` of this machine (an agent chat runs here, so `machine:` is refused). */
export const MODEL_PICK = /^[a-z0-9][a-z0-9_-]*\/[a-z0-9][a-z0-9._-]*$/;

/** Empty is the default (null); anything else must have the shape, at most 100 characters. */
export function parseModel(raw: unknown): string | null {
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw !== "string" || raw.length > 100 || !MODEL_PICK.test(raw.trim())) throw new AppError("model_invalid");
  return raw.trim();
}

/** With the Space's choices known, a pick must be one of them and available now; unknown choices leave it to the Space. */
export function checkModel(model: string | null | undefined, options: ModelOption[]): void {
  if (model == null || !options.length) return;
  if (!options.some((o) => o.value === model && !o.unavailable && !o.machine)) throw new AppError("model_invalid", 400, model);
}

/** The composer's `model`: undefined when the body has none (the doc keeps its pick), null for "" (back to default). */
export function parseMessageModel(body: unknown): string | null | undefined {
  if (!body || typeof body !== "object" || !("model" in body)) return undefined;
  return parseModel((body as { model?: unknown }).model);
}

/** A safe file name for uploads/: letters, digits, `.`, `_`, `-`; unique among `taken`. */
export function safeName(raw: string, taken: Set<string>): string {
  const base = raw.split(/[\\/]/).pop() ?? "file";
  const dot = base.lastIndexOf(".");
  const ext = dot > 0 ? base.slice(dot).toLowerCase().replace(/[^a-z0-9.]/g, "") : "";
  let stem = (dot > 0 ? base.slice(0, dot) : base).normalize("NFKD").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 60);
  if (!stem) stem = "file";
  let name = `${stem}${ext}`;
  for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${stem}-${i}${ext}`;
  taken.add(name.toLowerCase());
  return name;
}

export const isTextFile = (name: string) => {
  const dot = name.lastIndexOf(".");
  return dot >= 0 && TEXT_EXT.has(name.slice(dot).toLowerCase());
};

/** The `files` of a form: .txt and .md only; count and sizes checked; names made safe and unique among `taken`. */
export function parseFiles(fd: FormData, taken = new Set<string>()): FileIn[] {
  const raw = fd.getAll("files").filter((f): f is File => typeof f !== "string" && f.size > 0);
  if (raw.length > LIMITS.files) throw new AppError("too_many_files", 400, String(LIMITS.files));
  let total = 0;
  const files: FileIn[] = [];
  for (const f of raw) {
    if (!isTextFile(f.name)) throw new AppError("file_type", 400, f.name);
    if (f.size > LIMITS.fileBytes) throw new AppError("file_too_large", 400, f.name);
    total += f.size;
    if (total > LIMITS.totalBytes) throw new AppError("file_too_large", 400, "total");
    files.push({ name: safeName(f.name, taken), file: f });
  }
  return files;
}

const oneLine = (s: string) => s.trim().replace(/\s+/g, " ");

export function parseDocForm(fd: FormData): DocForm {
  const str = (k: string) => {
    const v = fd.get(k);
    return typeof v === "string" ? v : "";
  };
  const facts = str("facts").trim();
  if (!facts) throw new AppError("facts_missing");
  if (facts.length > LIMITS.facts) throw new AppError("facts_too_long", 400, String(LIMITS.facts));
  const kind = str("kind") || AUTO_KIND;
  if (kind !== AUTO_KIND && !ALL_KINDS.includes(kind)) throw new AppError("kind_invalid");
  const relation = (str("relation") || "unsure") as Relation;
  if (!RELATIONS.includes(relation)) throw new AppError("relation_invalid");
  const length = (str("length") || "standard") as Length;
  if (!LENGTHS.includes(length)) throw new AppError("length_invalid");
  const issuer = oneLine(str("issuer"));
  const recipient = oneLine(str("recipient"));
  if (issuer.length > LIMITS.field) throw new AppError("field_too_long", 400, `issuer:${LIMITS.field}`);
  if (recipient.length > LIMITS.field) throw new AppError("field_too_long", 400, `recipient:${LIMITS.field}`);
  const r = str("redhead");
  const redhead = r === "1" || r === "on" || r === "true";
  const files = parseFiles(fd);
  const model = parseModel(str("model"));
  return { kind, issuer, recipient, relation, facts, length, redhead, files, model };
}

export function parseMessage(body: unknown): string {
  const text = body && typeof body === "object" && typeof (body as { text?: unknown }).text === "string" ? (body as { text: string }).text.trim() : "";
  if (!text) throw new AppError("message_empty");
  if (text.length > LIMITS.message) throw new AppError("message_too_long", 400, String(LIMITS.message));
  return text;
}

/** A first title from the facts, until the draft's own title exists. */
export function titleFromFacts(kind: string, facts: string): string {
  const line = facts.split("\n").map((l) => l.replace(/^[#>*\-\s]+/, "").trim()).find(Boolean) ?? "";
  const short = line.length > 40 ? `${line.slice(0, 39)}…` : line;
  return kind !== AUTO_KIND ? `${kind} · ${short}` : short;
}
