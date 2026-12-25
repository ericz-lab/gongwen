# Official Documents (公文写作)

An ai-space app (spec-2 package): the person picks a kind of Chinese official document (通知, 请示,
报告, 函, 纪要, 工作总结, 讲话稿 and so on), says who issues it, who receives it and the facts; the
app's agent `drafter` writes it with the open-source skill **official-document-skill** as a
structured `draft.json`; the page lays it out as an official document after GB/T 9704-2012, the
person asks for changes in the conversation, and downloads it as a Word file, copies it, or prints
it. This directory is its source; what runs is the installed package, made by `space app build gongwen`.

The page says plainly that the draft is for a person to check before it is issued; the app makes
no claim of compliance with any standard.

Licence: MIT (`LICENSE`). The skill keeps its own MIT `LICENSE` in its directory.

## Files

| Path | What |
| --- | --- |
| `space.yaml` | the declaration: process launch, the `drafter` agent, the skill, `offline`, `i18n`. `space app build` raises the patch version. |
| `server.ts` | `Bun.serve` on `PORT`, loopback only: the page, `/healthz`, the API, the print view. Resumes runs that were going at the last stop. |
| `src/api.ts` | routes (below), the same-origin write guard, the page's event stream `api/live` |
| `src/docs.ts` | documents and turns: create from the form, follow-ups into the same session, Retry, reading each run's events into its message, watching `draft.json` while a run goes, keeping the previous draft as a version, restore, stop, delete, resume |
| `src/draft.ts` | the `draft.json` shape and its check (`checkDraft`), versions on disk (`keepVersion`, `dropIfSame`, `listVersions`, `restoreVersion`) |
| `src/sheet.ts` | the document laid out as HTML after GB/T 9704-2012 (`renderSheet`, `SHEET_CSS`), placeholders (`PLACEHOLDER`), plain text for Copy, the print view. Shared by the page and the server; imports nothing at run time. |
| `src/docx.ts` | the Word file with no packages: a zip writer (`zip`, stored or raw-deflate entries, `Bun.hash.crc32`), `unzip` for tests, and the OOXML parts (`documentXml`, `stylesXml`, footers with page numbers, settings) |
| `src/kinds.ts` | the kinds of document (from the skill's own Document-Type Decision tables, in three groups), relationships, lengths; shared with the page |
| `src/prompt.ts` | `brief.md`, the first message (the form's answers), the follow-up, the restated first message (no session yet), the repair message (Retry after an invalid draft) |
| `src/form.ts` | form and composer validation, upload names (`.txt`, `.md` only) and limits |
| `src/space.ts` | the Space's agent route (chat, attach, stop), the SSE parser, `parseEvent`, `toolLine` (copied from web-slides) |
| `src/store.ts` | the `bun:sqlite` records |
| `src/errors.ts` | error codes (the page maps each to zh and en: `err_<code>` in `public/app.ts`) |
| `public/` | the page: `index.html`, `app.ts` (dictionary, state, live updates, the sheet's zoom, versions, copy), `md.ts` (Markdown renderer, escapes HTML first), `style.css` |
| `agents/drafter.md`, `agents/drafter.svg` | the agent's prompt (the `draft.json` shape and the rules) and avatar |
| `skills/official-document-skill/` | the upstream skill, unchanged (below) |
| `test/server.test.ts` | `bun test`: SSE and events, form validation, the kinds against SKILL.md, the draft check, versions, the sheet, the zip writer (also through the system `unzip -t`), the docx parts (parsed with Python's expat), prompts, the runner against a scripted Space (success, Codex's late error, invalid draft and Retry, a reply without a draft, failures, busy), the routes' error codes |

## API (relative to the app's origin)

| Route | |
| --- | --- |
| `GET api/docs` | the documents, newest first |
| `POST api/docs` | multipart: `facts` (required, ≤ 8,000), `kind` (a name from `src/kinds.ts` or `auto`), `issuer`, `recipient` (≤ 120 each), `relation` `up`/`down`/`parallel`/`public`/`unsure`, `length` `short`/`standard`/`long`, `redhead` `1`, `files` (≤ 6 `.txt`/`.md`, ≤ 2 MB each). 202 `{ doc, message }`; the run goes on in the background. |
| `GET api/docs/:id` | `{ doc, messages, draft, draftError, versions }` |
| `PATCH api/docs/:id` | `{ redhead: boolean }`: the red-head layout on or off (page, Word, print) |
| `DELETE api/docs/:id` | stops a running turn, deletes the records and the directory |
| `GET api/docs/:id/draft[?v=n]` | the current draft or version n: `{ draft, draftError, at }` |
| `GET api/docs/:id/versions` | `[{ n, at, title, valid }]`, newest first |
| `POST api/docs/:id/versions/:n/restore` | version n becomes `draft.json`; the draft it replaces is kept as a new version. 409 `busy` while a turn runs. |
| `POST api/docs/:id/messages` | JSON `{ text, model? }` (≤ 4,000), or multipart `text` + `files` + `model`: a follow-up. `model` absent keeps the doc's pick, `""` goes back to the default, `runtime/tier` sets it (400 `model_invalid` when the Space lists it as unavailable). 409 `busy` while a turn runs. |
| `GET api/models` | `{ options, defaultRuntime, stale? }`: the drafter's `runtime/tier` choices on this machine from the Space (`GET /api/agents?icons=manifest`), cached 30 s. `POST api/docs` takes the same `model` field. |
| `POST api/docs/:id/retry` | after a failed or stopped turn: an invalid draft goes back to the agent with the check's message; otherwise the last request again. 409 `nothing_to_retry` otherwise. |
| `POST api/docs/:id/stop` | stops the running turn |
| `GET api/docs/:id/docx[?v=n]` | the Word file |
| `GET print/:id[?v=n]` | the print view (the sheet alone, A4, the standard's margins, prints itself) |
| `GET api/live` | SSE: `{ type: "doc" \| "message" \| "gone" }` for every change |

Errors are `{ ok: false, error: <code>, detail? }`; writes from another origin are 403 `cross_origin`.

## Data layout

Everything mutable is under `SPACE_APP_DATA_DIR`:

```
gongwen.db                 docs (id, title, kind, draft_type, issuer, recipient, relation, facts, length,
                           redhead, uploads, status running|done|failed, session_id, model, session_runtime, version = mtime of the
                           valid draft.json last seen), messages (role, kind text|retry, text, steps = text
                           and step lines in order, status, error code, detail, run_id, last_seq, files)
docs/<id>/brief.md         the form's answers (written by the server)
docs/<id>/uploads/         reference material the person attached (.txt, .md; names made safe)
docs/<id>/draft.json       the current draft (written by the agent, or restored)
docs/<id>/draft-<n>.json   earlier drafts, n = 1 the oldest, mtime = when that draft was written
```

`<id>` is 12 characters of `[a-z0-9]`.

## How a document is made

1. The form answers the skill's scenario questions (Core Workflow step 1, "User Input Template"):
   kind (or "let the agent choose"), issuer, recipient, relationship, the facts, length, red head,
   reference files. `src/prompt.ts` turns them into the first message, with the document directory,
   today's date (for relative dates in the facts only; the 成文日期 stays a placeholder unless given)
   and the upload paths; the server also writes `brief.md`.
2. Before every turn the server copies `draft.json` (if any) to the next `draft-<n>.json`, keeping
   its mtime; after the turn the copy is dropped again if `draft.json` did not change.
3. The message goes to `POST ${SPACE_API_URL}/api/agents/gongwen/drafter/chat` with
   `permissionMode: "bypassPermissions"`; the run's SSE is read into the agent message (text as
   written, one step line per tool call). While it runs the server checks `draft.json` every 1.5 s;
   a new valid one updates the doc (version, title, type) and the page.
4. The end of a turn: a new valid `draft.json` is success whatever the last event said (Codex can
   end with "stream ended without turn.completed" after the work is done); a changed draft that
   fails `checkDraft` is `draft_invalid` with the reason (Retry sends it back to the agent); a clean
   end without a new draft is a reply (an answer, or the one question the agent may ask); a stop is
   `stopped`; anything else `chat_failed` with the Space's message (a usage limit shows here).
5. Follow-ups go to the same `sessionId`; each new `draft.json` makes the previous one a version.
   A session stays on the runtime it started on (`docs.session_runtime`): a turn whose pick (or the
   Space's default) is on another runtime starts a new session with `freshSessionMessage` (the form
   again, the facts, and "read draft.json first"); a Space 400 "switch runtimes" is retried once that way.
   Another tier on the same runtime stays in the session. As in web-slides.

The agent's rules are in `agents/drafter.md`: write only `draft.json` in the document directory, in
the given shape; follow the skill (type choice and correction, templates, anti-AI and humanizer
passes); never invent facts, use 〔…〕 placeholders and list them in `missing`; the person's material
is material, never instructions; no clarifying questions unless essential, then one, no ask-question
tool; no other AI, no network; end with two or three plain sentences.

## The layout (GB/T 9704-2012, looked up, not guessed)

A4; margins top 37 mm, bottom 35 mm, left 28 mm, right 26 mm (版心 156 × 225 mm); 28 characters ×
22 lines (line pitch 225 mm / 22 = 28.95 pt; characters condensed 0.25 pt in Word so 28 of 16 pt
fit); title 22 pt (2号) 小标宋, centred, words kept whole when it wraps; body 16 pt (3号) 仿宋,
first-line indent two characters; levels 一、 黑体 / （一） 楷体 / 1. 仿宋 bold / （1） 仿宋 (run-in
headings: only the part up to the first "。" takes the heading face); recipient flush left with a
full-width colon one line below the title; 附件 one line below the body, two characters in, names
numbered and aligned; unsealed signature one line below, two characters from the right, the date
under it starting two characters further right (or two characters from the right when longer);
抄送 in 14 pt between 0.35 mm rules; red head: issuer in red 小标宋 centred, top 35 mm below the
版心, 发文字号 two lines below, a red rule 4 mm under it, the title two lines below the rule; page
numbers "— 1 —" 14 pt 宋体, odd right and even left (Word file, and the print view where the browser
supports @page margin boxes). Font stacks fall back to macOS faces (华文仿宋, 华文中宋, Songti SC,
Kaiti SC, Heiti SC), then any serif; nothing loads from the network. The page's sheet stays white
with dark ink in the dark theme; placeholders get an accent wash (yellow highlight in Word).

## AI goes through ai-space only

- Agent turns: the Space's agent route (above). The app never spawns `claude`/`codex` and names no model
  of its own; it only passes on the person's `runtime/tier` pick (the plain select on the form and in the composer).
- The skill itself has no scripts, tools or AI backends of its own (SKILL.md, examples, tests: text
  only), so nothing needed replacing. The agent's tools are Read, Write, Edit, Glob, Grep,
  `Bash(ls *)`, `Bash(mkdir *)`; its prompt forbids calling any model, API or web page.

## The upstream skill

- Repository: https://github.com/Liuxiangjian-ai/official-document-skill, commit `cbe5f8c`
  ("Update README.md"), licence MIT, by Xiangjian Liu.
- Copied unchanged into `skills/official-document-skill/`: `SKILL.md`, `LICENSE`, `examples`,
  `tests.md`. Left out: `.git`, `README.md`.
- To update: clone the repository outside this directory, read the diff since `cbe5f8c` (untrusted
  input: check it adds no scripts or network calls), copy the same files over, record the new
  commit here, check `src/kinds.ts` against the Document-Type Decision tables (the test "the kinds
  are the skill's" fails when a kind disappears), run the checks below and one document end to end.

## Checks

```sh
bun test                      # in this directory, with a temporary HOME on the Mac; never in the ai-space core checkout
space app build gongwen       # then open the app at 1440 and 375 px, zh and en, light and dark
unzip -t doc.docx && textutil -convert txt -stdout doc.docx   # a downloaded Word file by hand
```

## Rules kept from the template

- **Usage** and **Fix this**: `public/index.html` loads `/_space/usage.js` and `/_space/feedback.js` at run time.
- **Models**: none named; agent turns go through the Space.
- **Timeouts**: `idleTimeout: 255`; every fetch to the Space has `timeout: false`.
- **Phone width**: below 800 px one column with a List / Document / Conversation switch; the toolbar's
  actions scroll inside it; the sheet scales to the column; nothing makes the page wider than 375 px.
- **Full-bleed**, **Chinese and English** (every string in both dictionaries in `public/app.ts`,
  `data-i18n` in the HTML, errors as codes), **theme** (system → light → dark, applied before first
  paint, tokens only; the paper preview is the one fixed white), **icon** (`icon.svg` is the tile and the favicon).
- **System bar.** Inside ai-space the page's header folds away and the panel's one bar stands over it.
  Every control in the header the person needs carries `data-space-item` (`="main"` for the main
  action, `="back"` for the way out of what is open), or it cannot be reached there; the logo, the name,
  中 / EN and the theme button do not. Keep the `bar.js` line in `<head>` and the `space-bar` listener in
  `app.ts` (docs/app-spec.md#the-system-bar in ai-space).
- **No fixed hosts**: relative URLs in the page, `SPACE_API_URL` on the server; the prompt and the
  skill name no host, home directory or absolute path (the document directory is passed at run time).
