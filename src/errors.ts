/**
 * Every failure the API reports is a code, never page text: the page maps each code to Chinese and
 * English (public/app.ts, `err_<code>`). `detail` carries machine facts (a limit, what the Space said).
 */
export type ErrorCode =
  | "bad_request"
  | "facts_missing"
  | "facts_too_long"
  | "kind_invalid"
  | "relation_invalid"
  | "length_invalid"
  | "field_too_long"
  | "too_many_files"
  | "file_too_large"
  | "file_type"
  | "message_empty"
  | "message_too_long"
  | "model_invalid"
  | "not_found"
  | "version_not_found"
  | "busy"
  | "space_unavailable"
  | "chat_failed"
  | "interrupted"
  | "no_draft"
  | "draft_invalid"
  | "nothing_to_retry"
  | "cross_origin"
  | "internal";

export class AppError extends Error {
  constructor(readonly code: ErrorCode, readonly status = 400, readonly detail?: string) {
    super(detail ? `${code}: ${detail}` : code);
  }
}

export function errorResponse(e: unknown): Response {
  if (e instanceof AppError) return Response.json({ ok: false, error: e.code, ...(e.detail ? { detail: e.detail } : {}) }, { status: e.status });
  console.error(e);
  return Response.json({ ok: false, error: "internal" }, { status: 500 });
}
