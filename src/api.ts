/**
 * The app's HTTP surface, relative to its own origin: the JSON API under api/, the page's event
 * stream api/live, the Word file and the print view.
 */
import type { Docs, LiveEvent } from "./docs.ts";
import { buildDocx } from "./docx.ts";
import { AppError, errorResponse } from "./errors.ts";
import { parseDocForm, parseFiles, parseMessage, parseMessageModel, parseModel, type FileIn } from "./form.ts";
import { printPage } from "./sheet.ts";
import type { Draft } from "./draft.ts";

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "cache-control": "no-store" } });

/** Writes come from the app's own page only: never from another site or an opaque origin. */
export function sameOrigin(req: Request): boolean {
  if (req.method === "GET" || req.method === "HEAD") return true;
  const origin = req.headers.get("origin");
  if (origin === "null") return false;
  if (origin) {
    try {
      return new URL(origin).host === (req.headers.get("host") ?? new URL(req.url).host);
    } catch {
      return false;
    }
  }
  const site = req.headers.get("sec-fetch-site");
  return !site || site === "same-origin" || site === "none";
}

type Req = Request & { params: Record<string, string> };
type Handler = (req: Req) => Response | Promise<Response>;
const wrap = (fn: Handler): Handler => async (req) => {
  try {
    if (!sameOrigin(req)) throw new AppError("cross_origin", 403);
    return await fn(req);
  } catch (e) {
    return errorResponse(e);
  }
};

/** A file name for the download: the title in ASCII, else "document". */
export function downloadName(title: string, ext: string): string {
  const ascii = title.normalize("NFKD").replace(/[^\x20-\x7e]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).toLowerCase();
  return `${ascii || "document"}.${ext}`;
}

/** The real title as a file name for `filename*=UTF-8''…`: characters no file system allows become "-", at most 60 characters. */
export function downloadNameUtf8(title: string, ext: string): string {
  const trim = (s: string) => s.replace(/^[.\-\s]+|[.\-\s]+$/g, "");
  const tidy = title.normalize("NFC").replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, "-").replace(/\s+/g, "-");
  const name = trim(Array.from(trim(tidy)).slice(0, 60).join(""));
  return `${name || "document"}.${ext}`;
}

const rfc5987 = (s: string) => encodeURIComponent(s).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const disposition = (title: string, ext: string) => `attachment; filename="${downloadName(title, ext)}"; filename*=UTF-8''${rfc5987(downloadNameUtf8(title, ext))}`;

/** `?v=<n>`: a version; absent: the current draft. */
function versionParam(req: Request): number | undefined {
  const v = new URL(req.url).searchParams.get("v");
  if (v === null || v === "") return undefined;
  if (!/^\d{1,5}$/.test(v) || Number(v) < 1) throw new AppError("version_not_found", 404);
  return Number(v);
}

/** A draft that passed the check, current or version n; anything else is an error code. */
async function validDraft(docs: Docs, id: string, n?: number): Promise<Draft> {
  const s = await docs.draft(id, n);
  if (!s) throw new AppError("no_draft", 404);
  if ("error" in s) throw new AppError("draft_invalid", 409, s.error);
  return s.draft;
}

export function liveStream(docs: Docs, signal: AbortSignal, keepaliveMs = 20_000): Response {
  const enc = new TextEncoder();
  let off = () => {};
  let timer: ReturnType<typeof setInterval> | undefined;
  const body = new ReadableStream<Uint8Array>({
    start(ctrl) {
      const send = (s: string) => {
        try {
          ctrl.enqueue(enc.encode(s));
        } catch {
          close();
        }
      };
      const close = () => {
        off();
        if (timer) clearInterval(timer);
        try {
          ctrl.close();
        } catch {
          // already closed
        }
      };
      send(": hello\n\n");
      off = docs.subscribe((e: LiveEvent) => send(`data: ${JSON.stringify(e)}\n\n`));
      timer = setInterval(() => send(": keepalive\n\n"), keepaliveMs);
      signal.addEventListener("abort", close);
    },
    cancel() {
      off();
      if (timer) clearInterval(timer);
    },
  });
  return new Response(body, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}

export function apiRoutes(docs: Docs) {
  return {
    "/api/docs": {
      GET: wrap(() => json({ ok: true, docs: docs.store.docs() })),
      POST: wrap(async (req) => {
        let fd: FormData;
        try {
          fd = await req.formData();
        } catch {
          throw new AppError("bad_request");
        }
        const { doc, message } = await docs.create(parseDocForm(fd));
        return json({ ok: true, doc, message }, 202);
      }),
    },
    "/api/docs/:id": {
      GET: wrap(async (req) => {
        const doc = docs.must(req.params.id!);
        const [state, versions] = await Promise.all([docs.draft(doc.id), docs.versions(doc.id)]);
        return json({
          ok: true,
          doc,
          messages: docs.store.messages(doc.id),
          draft: state && "draft" in state ? state.draft : null,
          draftError: state && "error" in state ? state.error : null,
          versions,
        });
      }),
      PATCH: wrap(async (req) => {
        const body = (await req.json().catch(() => null)) as { redhead?: unknown } | null;
        if (!body || typeof body.redhead !== "boolean") throw new AppError("bad_request");
        return json({ ok: true, doc: await docs.setRedhead(req.params.id!, body.redhead) });
      }),
      DELETE: wrap(async (req) => {
        await docs.remove(req.params.id!);
        return json({ ok: true });
      }),
    },
    "/api/docs/:id/draft": {
      GET: wrap(async (req) => {
        docs.must(req.params.id!);
        const n = versionParam(req);
        const state = await docs.draft(req.params.id!, n);
        return json({ ok: true, draft: state && "draft" in state ? state.draft : null, draftError: state && "error" in state ? state.error : null, at: state?.at ?? 0 });
      }),
    },
    "/api/docs/:id/versions": {
      GET: wrap(async (req) => {
        docs.must(req.params.id!);
        return json({ ok: true, versions: await docs.versions(req.params.id!) });
      }),
    },
    "/api/docs/:id/versions/:n/restore": {
      POST: wrap(async (req) => {
        const n = req.params.n!;
        if (!/^\d{1,5}$/.test(n)) throw new AppError("version_not_found", 404);
        const doc = await docs.restore(req.params.id!, Number(n));
        return json({ ok: true, doc, versions: await docs.versions(doc.id) });
      }),
    },
    "/api/docs/:id/messages": {
      // JSON { text }, or multipart (text, files…) when the message carries reference material.
      POST: wrap(async (req) => {
        const doc = docs.must(req.params.id!);
        let text: string;
        let model: string | null | undefined;
        let files: FileIn[] = [];
        if ((req.headers.get("content-type") ?? "").toLowerCase().startsWith("multipart/form-data")) {
          let fd: FormData;
          try {
            fd = await req.formData();
          } catch {
            throw new AppError("bad_request");
          }
          const v = fd.get("text");
          text = parseMessage({ text: typeof v === "string" ? v : "" });
          const m = fd.get("model");
          model = m === null ? undefined : parseModel(m);
          files = parseFiles(fd, new Set(doc.uploads.map((n) => n.toLowerCase())));
        } else {
          const body = await req.json().catch(() => null);
          text = parseMessage(body);
          model = parseMessageModel(body);
        }
        return json({ ok: true, message: await docs.send(doc.id, text, files, model) }, 202);
      }),
    },
    "/api/models": {
      GET: wrap(async () => json({ ok: true, ...(await docs.models()) })),
    },
    "/api/docs/:id/retry": {
      POST: wrap(async (req) => json({ ok: true, message: await docs.retry(req.params.id!) }, 202)),
    },
    "/api/docs/:id/stop": {
      POST: wrap(async (req) => json({ ok: true, stopped: await docs.stop(req.params.id!) })),
    },
    "/api/docs/:id/docx": {
      GET: wrap(async (req) => {
        const doc = docs.must(req.params.id!);
        const draft = await validDraft(docs, doc.id, versionParam(req));
        return new Response(buildDocx(draft, { redhead: doc.redhead }), {
          headers: {
            "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "content-disposition": disposition(draft.title, "docx"),
            "cache-control": "no-store",
          },
        });
      }),
    },
    "/print/:id": {
      GET: wrap(async (req) => {
        const doc = docs.must(req.params.id!);
        const draft = await validDraft(docs, doc.id, versionParam(req));
        return new Response(printPage(draft, { redhead: doc.redhead }), {
          headers: {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "no-store",
            // Only its own inline style and the one print() call; nothing loads from anywhere.
            "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'self'",
          },
        });
      }),
    },
    "/api/live": { GET: (req: Request) => liveStream(docs, req.signal) },
  };
}
