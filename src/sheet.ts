/**
 * The draft laid out as an official document, after GB/T 9704-2012 (党政机关公文格式) as far as
 * CSS allows. Shared by the page (the sheet in the result region) and the server (the print view,
 * the plain text), so it imports nothing at run time.
 *
 * Numbers from the standard: A4; 天头 37 mm, 订口 28 mm, 版心 156 × 225 mm (so 26 mm right, 35 mm
 * bottom); 22 lines a page, 28 characters a line, 3号 (16 pt) 仿宋; title 2号 (22 pt) 小标宋, two
 * blank lines below the red rule; recipient one blank line below the title, flush left, full-width
 * colon; paragraphs indented two characters; levels 一、（一）1.（1）in 黑体, 楷体, 仿宋 (bold here,
 * as is common), 仿宋; 附件 one blank line below the body, indented two characters; unsealed
 * signature one blank line below, two characters from the right, the date on the next line with
 * its first character two characters right of the signature's (the date two characters from the
 * right when it is longer); 发文机关标志 red, centred, its top 35 mm below the top of the 版心;
 * 发文字号 two blank lines below it; the red rule 4 mm below the 发文字号, as wide as the 版心;
 * 抄送 in 4号 (14 pt) 仿宋 with one character either side, between a thick top and bottom rule
 * (0.35 mm); page numbers 4号 宋体 "— 1 —", 7 mm below the 版心, odd pages right, even left.
 */
import type { Block, Draft } from "./draft.ts";

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/**
 * Placeholders for what is still missing: 〔…〕 that is not a year (〔2026〕 in a document number),
 * and runs of X / × the skill's examples use (XX区, ××局). `mark` wraps each, the rest is escaped.
 */
export const PLACEHOLDER = /〔(?!\d{4}〕)[^〔〕\n]{1,40}〕|[X×]{2,}/g;
export function markPlaceholders(text: string, mark = (s: string) => `<mark class="gw-ph">${esc(s)}</mark>`): string {
  let out = "";
  let at = 0;
  for (const m of text.matchAll(PLACEHOLDER)) {
    out += esc(text.slice(at, m.index));
    out += mark(m[0]);
    at = m.index! + m[0].length;
  }
  return out + esc(text.slice(at));
}

/**
 * A heading item may be the heading alone or, as 公文 often set levels 2 to 4, a run-in heading
 * ending in "。" followed by its paragraph ("（一）消防安全。重点检查……"). Only the heading part
 * takes the heading's typeface. Returns [heading, rest].
 */
export function splitRunIn(b: Block): [string, string] {
  if (b.kind === "p") return ["", b.text];
  const at = b.text.indexOf("。");
  if (at < 0 || at === b.text.length - 1 || at > 40) return [b.text, ""];
  return [b.text.slice(0, at + 1), b.text.slice(at + 1)];
}

/** Display width in characters: CJK and full-width 1, ASCII half. */
export function widthOf(s: string): number {
  let w = 0;
  for (const c of s) w += c.charCodeAt(0) < 0x2e80 ? 0.5 : 1;
  return w;
}

/** The 发文机关标志's size in mm: at most 15 mm a character, never wider than the 版心 (150 mm used). */
export const orgSizeMm = (issuer: string) => Math.max(6, Math.min(15, 150 / Math.max(1, widthOf(issuer))));

/** Recipient with its full-width colon. */
export const recipientLine = (r: string) => (/[：:]$/.test(r) ? r.replace(/:$/, "：") : `${r}：`);

/** Attachment names without numbering of their own (the layout numbers them) or a final full stop. */
export const attachmentNames = (list: string[]) => list.map((a) => a.replace(/^\s*(附件\s*[：:]?\s*)?(\d+[.．、]\s*)?/, "").replace(/[。；;，,]$/, "").trim()).filter(Boolean);

/**
 * The title, its words kept whole when it wraps (GB/T 9704: 回行时要做到词意完整): each word of two or
 * more characters is a no-wrap span, found with Intl.Segmenter where the runtime has it.
 */
export function titleHtml(title: string): string {
  PLACEHOLDER.lastIndex = 0;
  const Seg = (Intl as unknown as { Segmenter?: new (l: string, o: { granularity: "word" }) => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter;
  if (!Seg || new RegExp(PLACEHOLDER.source).test(title)) return markPlaceholders(title);
  const out: string[] = [];
  for (const { segment } of new Seg("zh", { granularity: "word" }).segment(title)) out.push(Array.from(segment).length > 1 ? `<span class="gw-w">${esc(segment)}</span>` : esc(segment));
  return out.join("");
}

export type SheetOpts = { redhead: boolean };

/** The sheet's HTML. Every text is escaped; placeholders are marked. */
export function renderSheet(d: Draft, o: SheetOpts): string {
  const h: string[] = [];
  const red = o.redhead && !!d.issuer;
  h.push(`<article class="gw-sheet${red ? " gw-red" : ""}" lang="zh-CN">`);
  if (red) {
    h.push(`<header class="gw-rh"><div class="gw-org" style="font-size:${orgSizeMm(d.issuer).toFixed(2)}mm">${esc(d.issuer)}</div>`);
    if (d.docNumber) h.push(`<div class="gw-no">${markPlaceholders(d.docNumber)}</div>`);
    h.push(`<div class="gw-rule${d.docNumber ? "" : " gw-rule-tight"}"></div></header>`);
  } else if (d.docNumber) {
    h.push(`<div class="gw-no gw-no-plain">${markPlaceholders(d.docNumber)}</div>`);
  }
  h.push(`<h1 class="gw-title">${titleHtml(d.title)}</h1>`);
  if (d.recipient) h.push(`<p class="gw-to">${markPlaceholders(recipientLine(d.recipient))}</p>`);
  h.push(`<div class="gw-body">`);
  for (const b of d.body) {
    const [head, rest] = splitRunIn(b);
    if (b.kind === "p") h.push(`<p class="gw-p">${markPlaceholders(rest)}</p>`);
    else h.push(`<p class="gw-p gw-${b.kind}-line"><span class="gw-${b.kind}">${markPlaceholders(head)}</span>${rest ? markPlaceholders(rest) : ""}</p>`);
  }
  h.push(`</div>`);
  const atts = attachmentNames(d.attachments);
  if (atts.length) {
    const items = atts.length === 1 ? [markPlaceholders(atts[0]!)] : atts.map((a, i) => `${i + 1}.${markPlaceholders(a)}`);
    h.push(`<div class="gw-att"><span class="gw-att-label">附件：</span><span class="gw-att-list">${items.map((x) => `<span>${x}</span>`).join("")}</span></div>`);
  }
  if (d.signature || d.date) {
    h.push(`<div class="gw-sign">${d.signature ? `<p class="gw-sig">${markPlaceholders(d.signature)}</p>` : ""}${d.date ? `<p class="gw-date">${markPlaceholders(d.date)}</p>` : ""}</div>`);
  }
  if (d.cc) h.push(`<footer class="gw-banji"><p class="gw-cc">抄送：${markPlaceholders(d.cc)}</p></footer>`);
  h.push(`</article>`);
  return h.join("");
}

/** The document as plain text, for Copy: paragraphs indented with two full-width spaces. */
export function plainText(d: Draft): string {
  const out: string[] = [];
  if (d.docNumber) out.push(d.docNumber, "");
  out.push(d.title, "");
  if (d.recipient) out.push(recipientLine(d.recipient));
  for (const b of d.body) out.push(`　　${b.text}`);
  const atts = attachmentNames(d.attachments);
  if (atts.length) {
    out.push("");
    if (atts.length === 1) out.push(`　　附件：${atts[0]}`);
    else atts.forEach((a, i) => out.push(`${i === 0 ? "　　附件：" : "　　　　　"}${i + 1}.${a}`));
  }
  if (d.signature || d.date) {
    out.push("");
    if (d.signature) out.push(d.signature);
    if (d.date) out.push(d.date);
  }
  if (d.cc) out.push("", `抄送：${d.cc}`);
  return `${out.join("\n")}\n`;
}

const FONT_TITLE = `"FZXiaoBiaoSong-B05", "FZXiaoBiaoSong-B05S", "方正小标宋简体", "方正小标宋_GBK", "STZhongsong", "华文中宋", "Songti SC", "SimSun", serif`;
const FONT_BODY = `"FangSong_GB2312", "仿宋_GB2312", "FangSong", "STFangsong", "仿宋", "华文仿宋", "Songti SC", serif`;
const FONT_HEI = `"SimHei", "黑体", "Heiti SC", "STHeiti", "PingFang SC", sans-serif`;
const FONT_KAI = `"KaiTi_GB2312", "楷体_GB2312", "KaiTi", "STKaiti", "楷体", "Kaiti SC", serif`;
const FONT_SONG = `"SimSun", "宋体", "Songti SC", "STSong", serif`;

/**
 * The sheet's CSS: real millimetres and points on a 210 mm sheet; the page scales it with `zoom`.
 * The paper stays white with dark ink in both themes: it is a paper preview. Fonts come from the
 * machine only (no web fonts); the stacks fall back to 华文/macOS faces, then to any serif.
 */
export const SHEET_CSS = `
.gw-sheet {
  --gw-ch: calc(156mm / 28); --gw-ln: calc(225mm / 22); --gw-red: #e00000;
  box-sizing: border-box; display: flex; flex-direction: column; width: 210mm; min-height: 297mm;
  padding: 37mm 26mm 35mm 28mm; background: #fff; color: #111; text-align: justify;
  font-family: ${FONT_BODY}; font-size: 16pt; line-height: var(--gw-ln);
  letter-spacing: calc(var(--gw-ch) - 16pt); overflow-wrap: anywhere; -webkit-font-smoothing: antialiased;
}
:where(.gw-sheet) :where(p, h1) { margin: 0; }
.gw-rh { text-align: center; padding-top: 35mm; }
.gw-org { color: var(--gw-red); font-family: ${FONT_TITLE}; line-height: 1.1; letter-spacing: 0.04em; font-weight: normal; white-space: nowrap; }
.gw-no { text-align: center; margin-top: calc(2 * var(--gw-ln)); letter-spacing: 0; }
.gw-no-plain { margin: 0 0 var(--gw-ln); }
.gw-rule { margin-top: 4mm; border-top: 0.6mm solid var(--gw-red); }
.gw-rule-tight { margin-top: calc(1 * var(--gw-ln)); }
.gw-w { white-space: nowrap; }
.gw-title { font-family: ${FONT_TITLE}; font-size: 22pt; font-weight: normal; line-height: 1.5; letter-spacing: 0.02em; text-align: center; text-wrap: balance; }
.gw-red .gw-title { margin-top: calc(2 * var(--gw-ln)); }
.gw-to { margin-top: var(--gw-ln); }
.gw-p { text-indent: calc(2 * var(--gw-ch)); }
.gw-h1 { font-family: ${FONT_HEI}; }
.gw-h2 { font-family: ${FONT_KAI}; }
.gw-h3 { font-weight: bold; }
.gw-att { display: flex; margin-top: var(--gw-ln); padding-left: calc(2 * var(--gw-ch)); }
.gw-att-label { flex: none; }
.gw-att-list { display: flex; flex-direction: column; min-width: 0; }
.gw-sign { align-self: flex-end; margin: var(--gw-ln) calc(2 * var(--gw-ch)) 0 0; text-align: left; white-space: nowrap; }
.gw-date { padding-left: calc(2 * var(--gw-ch)); }
.gw-banji { margin-top: auto; padding-top: calc(2 * var(--gw-ln)); }
.gw-cc { border-top: 0.35mm solid #111; border-bottom: 0.35mm solid #111; padding: 1mm var(--gw-ch); font-size: 14pt; line-height: 1.6; letter-spacing: 0; text-align: left; }
.gw-ph { background: color-mix(in srgb, var(--accent, #4f46e5) 18%, transparent); color: inherit; border-radius: 1mm; }
`;

const PRINT_CSS = `
@page { size: A4; margin: 37mm 26mm 35mm 28mm; }
@page :right { @bottom-right { content: "— " counter(page) " —"; font: 14pt ${FONT_SONG}; vertical-align: top; padding-top: 7mm; margin-right: 4.9mm; } }
@page :left { @bottom-left { content: "— " counter(page) " —"; font: 14pt ${FONT_SONG}; vertical-align: top; padding-top: 7mm; margin-left: 4.9mm; } }
html, body { margin: 0; background: #e5e5e5; }
body { padding: 16px 0; }
.gw-sheet { margin: 0 auto; }
@media print {
  html, body { background: #fff; padding: 0; }
  .gw-sheet { width: auto; min-height: 0; padding: 0; margin: 0; }
  .gw-ph { background: none; }
}
`;

/** The print view: the sheet alone on A4 with the standard's margins; prints itself once loaded. */
export function printPage(d: Draft, o: SheetOpts): string {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(d.title)}</title><style>${SHEET_CSS}${PRINT_CSS}</style></head><body>${renderSheet(d, o)}<script>addEventListener("load",function(){setTimeout(function(){window.print()},300)})</script></body></html>`;
}
