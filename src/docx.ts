/**
 * The Word file, written here with no packages: a .docx is a zip of XML parts. `zip()` is a small
 * zip writer (stored or raw-deflate entries, CRC-32 from Bun.hash.crc32); `buildDocx()` writes the
 * parts: [Content_Types].xml, _rels/.rels, word/document.xml, word/styles.xml, and for the page
 * numbers word/settings.xml (odd and even footers), word/footer1.xml, word/footer2.xml and
 * word/_rels/document.xml.rels (which links styles, settings and footers to the document).
 *
 * Layout after GB/T 9704-2012, the same numbers as src/sheet.ts: A4, margins 37 / 35 / 28 / 26 mm,
 * 28 characters × 22 lines in the 156 × 225 mm 版心 (line pitch 225 mm / 22 = 28.95 pt, a fixed
 * line; characters condensed 0.25 pt so 28 of 16 pt fit 156 mm), East-Asian fonts through
 * w:rFonts w:eastAsia (方正小标宋简体, 仿宋_GB2312, 黑体, 楷体_GB2312; 宋体 for page numbers).
 */
import type { Block, Draft } from "./draft.ts";
import { attachmentNames, orgSizeMm, PLACEHOLDER, recipientLine, splitRunIn, widthOf } from "./sheet.ts";

// ---- zip ----

export type ZipEntry = { name: string; data: Uint8Array | string };

const u16 = (v: DataView, at: number, n: number) => v.setUint16(at, n, true);
const u32 = (v: DataView, at: number, n: number) => v.setUint32(at, n >>> 0, true);

/** DOS date and time of `d` (local time), as zip headers keep them. */
function dosTime(d: Date): [number, number] {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const date = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return [time, date];
}

/**
 * A zip archive. Each entry is deflated (method 8, raw DEFLATE from Bun.deflateSync) unless that
 * does not make it smaller, then stored (method 0). Names are UTF-8 (flag bit 11).
 */
export function zip(entries: ZipEntry[], now = new Date()): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder();
  const [time, date] = dosTime(now);
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = enc.encode(e.name);
    const raw = (typeof e.data === "string" ? enc.encode(e.data) : e.data) as Uint8Array<ArrayBuffer>;
    const crc = Bun.hash.crc32(raw);
    const deflated = Bun.deflateSync(raw);
    const stored = deflated.length >= raw.length;
    const body = stored ? raw : deflated;
    const method = stored ? 0 : 8;
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    u32(lv, 0, 0x04034b50);
    u16(lv, 4, 20);
    u16(lv, 6, 0x0800);
    u16(lv, 8, method);
    u16(lv, 10, time);
    u16(lv, 12, date);
    u32(lv, 14, crc);
    u32(lv, 18, body.length);
    u32(lv, 22, raw.length);
    u16(lv, 26, name.length);
    u16(lv, 28, 0);
    local.set(name, 30);
    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    u32(cv, 0, 0x02014b50);
    u16(cv, 4, 20);
    u16(cv, 6, 20);
    u16(cv, 8, 0x0800);
    u16(cv, 10, method);
    u16(cv, 12, time);
    u16(cv, 14, date);
    u32(cv, 16, crc);
    u32(cv, 20, body.length);
    u32(cv, 24, raw.length);
    u16(cv, 28, name.length);
    // extra, comment, disk start, internal and external attributes: 0
    u32(cv, 42, offset);
    central.set(name, 46);
    locals.push(local, body);
    centrals.push(central);
    offset += local.length + body.length;
  }
  const cdSize = centrals.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  u32(ev, 0, 0x06054b50);
  u16(ev, 8, entries.length);
  u16(ev, 10, entries.length);
  u32(ev, 12, cdSize);
  u32(ev, 16, offset);
  const out = new Uint8Array(offset + cdSize + 22);
  let at = 0;
  for (const part of [...locals, ...centrals, end]) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** The entries of a zip made by `zip()` (or any zip without data descriptors), for tests. */
export function unzip(buf: Uint8Array): { name: string; data: Uint8Array; method: number; crcOk: boolean }[] {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("no end of central directory");
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const out = [];
  for (let k = 0; k < count; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error("bad central header");
    const method = v.getUint16(p + 10, true);
    const crc = v.getUint32(p + 16, true);
    const csize = v.getUint32(p + 20, true);
    const nlen = v.getUint16(p + 28, true);
    const elen = v.getUint16(p + 30, true);
    const clen = v.getUint16(p + 32, true);
    const off = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nlen));
    if (v.getUint32(off, true) !== 0x04034b50) throw new Error("bad local header");
    const lstart = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
    const body = buf.subarray(lstart, lstart + csize);
    const data = method === 8 ? Bun.inflateSync(body as Uint8Array<ArrayBuffer>) : body.slice();
    out.push({ name, data, method, crcOk: (Bun.hash.crc32(data as Uint8Array<ArrayBuffer>) >>> 0) === crc });
    p += 46 + nlen + elen + clen;
  }
  return out;
}

// ---- document ----

/** Text for XML: the five escapes, and characters XML 1.0 does not allow dropped. */
export const xml = (s: string) =>
  s
    .replace(/[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const MM = 1440 / 25.4;
const tw = (mm: number) => Math.round(mm * MM);
/** Line pitch: 225 mm / 22 lines = 579 twips (28.95 pt). */
export const LINE = Math.floor(tw(225) / 22);
/** One character of 16 pt condensed 0.25 pt: 15.75 pt = 315 twips; 28 of them fill 156 mm. */
const CH = 315;
const RED = "E00000";

const F = {
  title: "方正小标宋简体",
  body: "仿宋_GB2312",
  hei: "黑体",
  kai: "楷体_GB2312",
  song: "宋体",
  latin: "Times New Roman",
};
const fonts = (ea: string, latin = F.latin) => `<w:rFonts w:ascii="${latin}" w:hAnsi="${latin}" w:eastAsia="${ea}" w:cs="${latin}" w:hint="eastAsia"/>`;

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

/** Runs for a text, the placeholders highlighted so the person sees what to fill. */
function runs(text: string, rPr = ""): string {
  const out: string[] = [];
  let at = 0;
  const run = (s: string, extra = "") => {
    if (!s) return;
    const props = rPr || extra ? `<w:rPr>${rPr}${extra}</w:rPr>` : "";
    out.push(`<w:r>${props}<w:t xml:space="preserve">${xml(s)}</w:t></w:r>`);
  };
  for (const m of text.matchAll(PLACEHOLDER)) {
    run(text.slice(at, m.index));
    run(m[0], '<w:highlight w:val="yellow"/>');
    at = m.index! + m[0].length;
  }
  run(text.slice(at));
  return out.join("");
}

const para = (style: string, body: string, pPr = "") => `<w:p><w:pPr><w:pStyle w:val="${style}"/>${pPr}</w:pPr>${body}</w:p>`;

function blockXml(b: Block): string {
  if (b.kind === "p") return para("GwBody", runs(b.text));
  const [head, rest] = splitRunIn(b);
  const level = Number(b.kind.slice(1));
  return para(`GwH${level}`, runs(head, `<w:rStyle w:val="GwH${level}Char"/>`) + runs(rest));
}

export type DocxOpts = { redhead: boolean };

export function documentXml(d: Draft, o: DocxOpts): string {
  const p: string[] = [];
  const red = o.redhead && !!d.issuer;
  if (red) {
    const pt = orgSizeMm(d.issuer) * (72 / 25.4);
    const sz = Math.round(pt * 2);
    const line = Math.round(pt * 1.2 * 20);
    // Top of the 发文机关标志 35 mm below the top of the 版心; without a 发文字号 the red rule goes under it.
    const rule = d.docNumber ? "" : `<w:pBdr><w:bottom w:val="single" w:sz="14" w:space="11" w:color="${RED}"/></w:pBdr>`;
    p.push(para("GwOrg", `<w:r><w:rPr><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${xml(d.issuer)}</w:t></w:r>`, `${rule}<w:spacing w:before="${tw(35)}" w:after="0" w:line="${line}" w:lineRule="exact"/>`));
    if (d.docNumber) p.push(para("GwNo", runs(d.docNumber), `<w:pBdr><w:bottom w:val="single" w:sz="14" w:space="11" w:color="${RED}"/></w:pBdr><w:spacing w:before="${2 * LINE}"/>`));
    p.push(para("GwTitle", runs(d.title), `<w:spacing w:before="${2 * LINE}"/>`));
  } else {
    if (d.docNumber) p.push(para("GwNo", runs(d.docNumber), `<w:spacing w:after="${LINE}"/>`));
    p.push(para("GwTitle", runs(d.title)));
  }
  if (d.recipient) p.push(para("GwTo", runs(recipientLine(d.recipient))));
  for (const b of d.body) p.push(blockXml(b));
  const atts = attachmentNames(d.attachments);
  if (atts.length) {
    // "附件：" two characters in; the names of a list line up under the first one's number.
    const left = (2 + 3) * CH;
    atts.forEach((a, i) => {
      const text = atts.length === 1 ? a : `${i + 1}.${a}`;
      if (i === 0) p.push(para("GwAtt", runs(`附件：${text}`), `<w:spacing w:before="${LINE}"/><w:ind w:left="${left}" w:hanging="${3 * CH}"/>`));
      else p.push(para("GwAtt", runs(text), `<w:ind w:left="${left}"/>`));
    });
  }
  if (d.signature || d.date) {
    // Unsealed: signature two characters from the right; the date's first character two to the
    // right of the signature's, or the date two from the right when it is the longer one.
    const s = Math.ceil(widthOf(d.signature));
    const dt = Math.ceil(widthOf(d.date));
    const w = Math.max(s, dt + 2);
    const start = Math.max(0, 28 - 2 - w);
    if (d.signature) p.push(para("GwSign", runs(d.signature), `<w:spacing w:before="${LINE}"/><w:ind w:left="${start * CH}"/>`));
    if (d.date) p.push(para("GwSign", runs(d.date), `${d.signature ? "" : `<w:spacing w:before="${LINE}"/>`}<w:ind w:left="${(start + 2) * CH}"/>`));
  }
  if (d.cc) p.push(para("GwCc", runs(`抄送：${d.cc}`)));
  const sect = `<w:sectPr><w:footerReference w:type="default" r:id="rIdF1"/><w:footerReference w:type="even" r:id="rIdF2"/><w:pgSz w:w="${tw(210)}" w:h="${tw(297)}"/><w:pgMar w:top="${tw(37)}" w:right="${tw(26)}" w:bottom="${tw(35)}" w:left="${tw(28)}" w:header="851" w:footer="${tw(22)}" w:gutter="0"/><w:docGrid w:type="lines" w:linePitch="${LINE}"/></w:sectPr>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ${NS}><w:body>${p.join("")}${sect}</w:body></w:document>`;
}

export function stylesXml(): string {
  const exact = (line = LINE) => `<w:spacing w:before="0" w:after="0" w:line="${line}" w:lineRule="exact"/>`;
  const pStyle = (id: string, name: string, pPr: string, rPr: string, based = "Normal") =>
    `<w:style w:type="paragraph" w:customStyle="1" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="${based}"/><w:qFormat/><w:pPr>${pPr}</w:pPr><w:rPr>${rPr}</w:rPr></w:style>`;
  const cStyle = (id: string, name: string, rPr: string) =>
    `<w:style w:type="character" w:customStyle="1" w:styleId="${id}"><w:name w:val="${name}"/><w:rPr>${rPr}</w:rPr></w:style>`;
  const sz = (half: number) => `<w:sz w:val="${half}"/><w:szCs w:val="${half}"/>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles ${NS}>
<w:docDefaults><w:rPrDefault><w:rPr>${fonts(F.body)}<w:spacing w:val="-5"/><w:kern w:val="0"/>${sz(32)}<w:lang w:val="en-US" w:eastAsia="zh-CN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr>${exact()}<w:jc w:val="both"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr>${exact()}<w:jc w:val="both"/></w:pPr><w:rPr>${fonts(F.body)}<w:spacing w:val="-5"/>${sz(32)}</w:rPr></w:style>
${pStyle("GwOrg", "公文 发文机关标志", `<w:jc w:val="center"/>`, `${fonts(F.title)}<w:color w:val="${RED}"/><w:spacing w:val="10"/>`)}
${pStyle("GwNo", "公文 发文字号", `<w:jc w:val="center"/>`, `<w:spacing w:val="0"/>`)}
${pStyle("GwTitle", "公文 标题", `<w:spacing w:before="0" w:after="${LINE}" w:line="700" w:lineRule="exact"/><w:jc w:val="center"/><w:outlineLvl w:val="0"/>`, `${fonts(F.title)}<w:spacing w:val="0"/>${sz(44)}`)}
${pStyle("GwTo", "公文 主送机关", `<w:jc w:val="left"/>`, "")}
${pStyle("GwBody", "公文 正文", `<w:ind w:firstLine="${2 * CH}"/>`, "")}
${pStyle("GwH1", "公文 一级标题", `<w:outlineLvl w:val="1"/>`, "", "GwBody")}
${pStyle("GwH2", "公文 二级标题", `<w:outlineLvl w:val="2"/>`, "", "GwBody")}
${pStyle("GwH3", "公文 三级标题", `<w:outlineLvl w:val="3"/>`, "", "GwBody")}
${pStyle("GwH4", "公文 四级标题", `<w:outlineLvl w:val="4"/>`, "", "GwBody")}
${cStyle("GwH1Char", "公文 一级标题字", fonts(F.hei))}
${cStyle("GwH2Char", "公文 二级标题字", fonts(F.kai))}
${cStyle("GwH3Char", "公文 三级标题字", "<w:b/><w:bCs/>")}
${cStyle("GwH4Char", "公文 四级标题字", "")}
${pStyle("GwAtt", "公文 附件说明", `<w:jc w:val="left"/>`, "")}
${pStyle("GwSign", "公文 署名和成文日期", `<w:jc w:val="left"/>`, "")}
${pStyle("GwCc", "公文 抄送", `<w:pBdr><w:top w:val="single" w:sz="8" w:space="1" w:color="000000"/><w:bottom w:val="single" w:sz="8" w:space="1" w:color="000000"/></w:pBdr><w:spacing w:before="${2 * LINE}" w:after="0" w:line="${Math.round(LINE * 0.9)}" w:lineRule="exact"/><w:ind w:left="280" w:right="280" w:hanging="0"/><w:jc w:val="left"/>`, `<w:spacing w:val="0"/>${sz(28)}`)}
<w:style w:type="paragraph" w:customStyle="1" w:styleId="GwFooter"><w:name w:val="公文 页码"/><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr>${fonts(F.song, F.song)}<w:spacing w:val="0"/>${sz(28)}</w:rPr></w:style>
</w:styles>`;
}

/** A footer with "— PAGE —": odd pages right, one character in; even pages left. */
function footerXml(side: "right" | "left"): string {
  const ind = side === "right" ? `<w:ind w:right="280"/>` : `<w:ind w:left="280"/>`;
  const t = (s: string) => `<w:r><w:t xml:space="preserve">${s}</w:t></w:r>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:ftr ${NS}><w:p><w:pPr><w:pStyle w:val="GwFooter"/>${ind}<w:jc w:val="${side}"/></w:pPr>${t("— ")}<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>${t("1")}<w:r><w:fldChar w:fldCharType="end"/></w:r>${t(" —")}</w:p></w:ftr>`;
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/word/footer2.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
const DOC_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdT" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rIdF1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/><Relationship Id="rIdF2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer2.xml"/></Relationships>`;
const SETTINGS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings ${NS}><w:evenAndOddHeaders/><w:defaultTabStop w:val="420"/><w:characterSpacingControl w:val="compressPunctuation"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`;

/** The whole .docx for a draft. */
export function buildDocx(d: Draft, o: DocxOpts, now = new Date()): Uint8Array<ArrayBuffer> {
  return zip(
    [
      { name: "[Content_Types].xml", data: CONTENT_TYPES },
      { name: "_rels/.rels", data: ROOT_RELS },
      { name: "word/document.xml", data: documentXml(d, o) },
      { name: "word/styles.xml", data: stylesXml() },
      { name: "word/settings.xml", data: SETTINGS },
      { name: "word/footer1.xml", data: footerXml("right") },
      { name: "word/footer2.xml", data: footerXml("left") },
      { name: "word/_rels/document.xml.rels", data: DOC_RELS },
    ],
    now,
  );
}
