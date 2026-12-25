// Relative URLs only: ai-space serves the app under an origin of its own.
import { escapeHtml, renderMarkdown } from "./md.ts";
import { AUTO_KIND, KIND_GROUPS } from "../src/kinds.ts";
import { plainText, renderSheet, SHEET_CSS } from "../src/sheet.ts";
import type { Draft } from "../src/draft.ts";

// Every visible string, in Chinese and English (docs/app-spec.md#app-pages in ai-space). Add a key
// to both dictionaries; mark fixed text in index.html with data-i18n="key". The documents
// themselves are Chinese whatever the page's language.
const MESSAGES = {
  en: {
    title: "Official Documents",
    language: "Language",
    theme_system: "Theme: system",
    theme_light: "Theme: light",
    theme_dark: "Theme: dark",
    themeNext: "click to change",
    tab_list: "List",
    tab_result: "Document",
    tab_convo: "Conversation",
    tabs: "Show",
    new: "New document",
    list_empty: "No documents yet",
    loading: "Loading…",
    download: "Download Word",
    download_short: "Word",
    download_hint: "Download as a Word file (.docx)",
    copy: "Copy text",
    copied: "Copied",
    copy_failed: "Could not copy",
    print: "Print",
    print_hint: "Open a print view of the document (A4)",
    versions: "Versions",
    versions_n: "Versions ({n})",
    versions_none: "No earlier versions yet. Each change the agent makes keeps the draft before it here.",
    version_label: "Version {n}",
    version_view: "View",
    version_restore: "Restore",
    version_current: "Current draft",
    viewing: "Viewing version {n}, {when}.",
    back_current: "Back to the current draft",
    delete: "Delete",
    delete_ask: "Delete this document?",
    delete_yes: "Delete",
    cancel: "Cancel",
    writing: "The agent is writing the document",
    writing_note: "Usually under a minute or two.",
    changing: "The agent is changing the document; the sheet follows",
    no_draft: "There is no document yet: the agent replied in the conversation.",
    no_draft_failed: "There is no document yet: the agent did not write one. See the conversation.",
    invalid_draft: "The agent wrote a draft the app cannot read: {detail}",
    retry: "Retry",
    retry_sent: "Retry",
    missing: "Still needed:",
    redhead_toggle: "Red-head layout",
    honest: "A draft for a person to check before it is issued. The app makes no claim that it meets any standard.",
    sheet_label: "The document",
    form_title: "A new document",
    f_kind: "Kind of document",
    kind_auto: "Let the agent choose",
    group_statutory: "Statutory documents (法定公文)",
    group_routine: "Routine writing (事务文书)",
    group_speech: "Speeches and publicity (讲话与宣传)",
    f_issuer: "Issued by (optional)",
    f_issuer_ph: "For example: XX公司行政部",
    f_recipient: "Addressed to (optional)",
    f_recipient_ph: "For example: 公司各部门",
    f_relation: "Relationship",
    rel_up: "Upward (上行)",
    rel_down: "Downward (下行)",
    rel_parallel: "Parallel (平行)",
    rel_public: "To the public",
    rel_unsure: "Not sure",
    f_facts: "The matter and the facts",
    f_facts_ph: "What happened, what is asked or decided, who does what, dates, numbers, deadlines, contacts. The agent uses only what you write here and marks what is missing.",
    f_facts_note: "Chinese or English; the document is written in Chinese.",
    f_length: "Length",
    len_short: "Short",
    len_standard: "Standard",
    len_long: "Long",
    f_layout: "Layout",
    f_redhead: "Formal red-head (红头) layout",
    f_files: "Reference material (optional)",
    f_files_note: "Text or Markdown files; up to 6, 2 MB each.",
    f_files_remove: "Remove {name}",
    f_files_pick: "Choose files",
    f_submit: "Write the document",
    f_sending: "Starting…",
    you: "You",
    agent: "Drafter",
    steps: "{n} steps",
    meta_auto: "type chosen by the agent",
    meta_redhead: "red head",
    meta_short: "short",
    meta_standard: "standard length",
    meta_long: "long",
    working: "Working…",
    stopped: "Stopped. The draft before this turn is kept; say how to go on.",
    composer_ph: "Ask for a change, for example: 语气再正式一点",
    composer_wait: "Wait for the agent to finish, or stop it.",
    composer_hint: "Enter to send · Shift+Enter for a new line",
    attach: "Attach reference material",
    mark_running: "Being written",
    mark_failed: "Not finished",
    send: "Send",
    stop: "Stop",
    just_now: "just now",
    model: "Model",
    model_default: "Default (the Space's choice)",
    model_gone: "(not available)",
    model_unavail: "(not available: {reason})",
    model_signed_out: "not signed in",
    model_offline: "offline",
    model_switch_note: "Another runtime starts a new session: the agent will not remember this conversation; the document itself is unaffected.",
    tier_basic: "Basic",
    tier_junior: "Junior",
    tier_intermediate: "Intermediate",
    tier_advanced: "Advanced",
    err_model_invalid: "This model cannot be used here. Choose another one, or Default.",
    err_bad_request: "The request was malformed.",
    err_facts_missing: "Write the matter and the facts.",
    err_facts_too_long: "The facts are too long (at most {detail} characters).",
    err_kind_invalid: "Choose a kind of document.",
    err_relation_invalid: "Choose a relationship.",
    err_length_invalid: "Choose a length.",
    err_field_too_long: "This line is too long.",
    err_too_many_files: "Too many files (at most {detail}).",
    err_file_too_large: "A file is too large: {detail}.",
    err_file_type: "This kind of file cannot be attached: {detail}. Use .txt or .md.",
    err_message_empty: "Write a message first.",
    err_message_too_long: "The message is too long (at most {detail} characters).",
    err_not_found: "This document no longer exists.",
    err_version_not_found: "This version no longer exists.",
    err_busy: "The agent is still working on this document. Wait for it to finish, or stop it.",
    err_space_unavailable: "This app needs ai-space to write documents: open it from your Space.",
    err_chat_failed: "The agent could not finish this turn. {detail}",
    err_interrupted: "The run was interrupted before it finished.",
    err_no_draft: "There is no document to download yet.",
    err_draft_invalid: "The agent's draft does not pass the app's check: {detail}",
    err_nothing_to_retry: "There is nothing to retry.",
    err_cross_origin: "That request was refused.",
    err_internal: "Something went wrong in the app.",
    err_network: "The app is not answering. Check the connection and try again.",
  },
  zh: {
    title: "公文写作",
    language: "语言",
    theme_system: "主题：跟随系统",
    theme_light: "主题：浅色",
    theme_dark: "主题：深色",
    themeNext: "点击切换",
    tab_list: "列表",
    tab_result: "公文",
    tab_convo: "对话",
    tabs: "显示",
    new: "新建公文",
    list_empty: "还没有公文",
    loading: "加载中…",
    download: "下载 Word",
    download_short: "Word",
    download_hint: "下载为 Word 文件（.docx）",
    copy: "复制文本",
    copied: "已复制",
    copy_failed: "没能复制",
    print: "打印",
    print_hint: "打开公文的打印视图（A4）",
    versions: "版本",
    versions_n: "版本（{n}）",
    versions_none: "还没有早先的版本。智能体每改一次，改之前的稿子都会留在这里。",
    version_label: "第 {n} 版",
    version_view: "查看",
    version_restore: "恢复",
    version_current: "当前稿",
    viewing: "正在看第 {n} 版（{when}）。",
    back_current: "回到当前稿",
    delete: "删除",
    delete_ask: "删除这份公文？",
    delete_yes: "删除",
    cancel: "取消",
    writing: "智能体正在拟稿",
    writing_note: "通常一两分钟以内。",
    changing: "智能体正在修改，稿面会跟着更新",
    no_draft: "还没有公文：智能体在对话里回复了。",
    no_draft_failed: "还没有公文：智能体没有写出来，请看对话。",
    invalid_draft: "智能体写出的稿子应用读不了：{detail}",
    retry: "重试",
    retry_sent: "重试",
    missing: "需补充信息：",
    redhead_toggle: "红头格式",
    honest: "这是草稿，印发前须经人工核对。本应用不保证它符合任何标准。",
    sheet_label: "公文",
    form_title: "新的公文",
    f_kind: "文种",
    kind_auto: "让智能体判断",
    group_statutory: "法定公文",
    group_routine: "事务文书",
    group_speech: "讲话与宣传",
    f_issuer: "发文机关（可不填）",
    f_issuer_ph: "例如：XX公司行政部",
    f_recipient: "主送机关（可不填）",
    f_recipient_ph: "例如：公司各部门",
    f_relation: "行文关系",
    rel_up: "上行",
    rel_down: "下行",
    rel_parallel: "平行",
    rel_public: "面向公众",
    rel_unsure: "不确定",
    f_facts: "事由和事实",
    f_facts_ph: "发生了什么、要请示或部署什么、谁来做、日期、数字、时限、联系人。智能体只用这里写的内容，缺的会标出来。",
    f_facts_note: "中英文都可以；公文用中文写。",
    f_length: "篇幅",
    len_short: "简短",
    len_standard: "标准",
    len_long: "详细",
    f_layout: "版式",
    f_redhead: "正式红头版式",
    f_files: "参考材料（可不填）",
    f_files_note: "文本或 Markdown 文件；最多 6 个，每个不超过 2 MB。",
    f_files_remove: "移除 {name}",
    f_files_pick: "选择文件",
    f_submit: "开始拟稿",
    f_sending: "正在开始…",
    you: "你",
    agent: "公文拟稿",
    steps: "{n} 个步骤",
    meta_auto: "文种由智能体判断",
    meta_redhead: "红头",
    meta_short: "简短",
    meta_standard: "标准篇幅",
    meta_long: "详细",
    working: "正在处理…",
    stopped: "已停止。这一轮之前的稿子还在；可以接着说怎么改。",
    composer_ph: "说说要改什么，例如：语气再正式一点",
    composer_wait: "等智能体做完，或者先停下它。",
    composer_hint: "Enter 发送 · Shift+Enter 换行",
    attach: "添加参考材料",
    mark_running: "正在写",
    mark_failed: "没写完",
    send: "发送",
    stop: "停止",
    just_now: "刚刚",
    model: "模型",
    model_default: "默认（跟随 Space 设置）",
    model_gone: "（不可用）",
    model_unavail: "（不可用：{reason}）",
    model_signed_out: "未登录",
    model_offline: "离线",
    model_switch_note: "换运行时会开一个新会话：智能体不记得之前的对话，公文本身不受影响。",
    tier_basic: "基础",
    tier_junior: "初级",
    tier_intermediate: "中级",
    tier_advanced: "高级",
    err_model_invalid: "这个模型在这里用不了，请换一个，或选默认。",
    err_bad_request: "请求格式不对。",
    err_facts_missing: "请写下事由和事实。",
    err_facts_too_long: "事实太长了（最多 {detail} 个字符）。",
    err_kind_invalid: "请选一个文种。",
    err_relation_invalid: "请选行文关系。",
    err_length_invalid: "请选篇幅。",
    err_field_too_long: "这一栏太长了。",
    err_too_many_files: "文件太多了（最多 {detail} 个）。",
    err_file_too_large: "有文件太大：{detail}。",
    err_file_type: "这类文件不能添加：{detail}。请用 .txt 或 .md。",
    err_message_empty: "先写点什么。",
    err_message_too_long: "消息太长了（最多 {detail} 个字符）。",
    err_not_found: "这份公文已经不存在。",
    err_version_not_found: "这个版本已经不存在。",
    err_busy: "智能体还在处理这份公文。等它做完，或者先停下它。",
    err_space_unavailable: "这个应用要在 ai-space 里才能写公文：请从你的 Space 打开它。",
    err_chat_failed: "智能体这一轮没能完成。{detail}",
    err_interrupted: "这次运行在完成前被中断了。",
    err_no_draft: "还没有可以下载的公文。",
    err_draft_invalid: "智能体的稿子没通过应用的检查：{detail}",
    err_nothing_to_retry: "没有可以重试的内容。",
    err_cross_origin: "这个请求被拒绝了。",
    err_internal: "应用内部出了点问题。",
    err_network: "应用没有响应，请检查连接后再试。",
  },
} as const;
type Lang = keyof typeof MESSAGES;
type Key = keyof (typeof MESSAGES)["en"];
type Theme = "system" | "light" | "dark";

type Doc = {
  id: string; title: string; kind: string; draftType: string; issuer: string; recipient: string; relation: string; facts: string;
  length: "short" | "standard" | "long"; redhead: boolean; uploads: string[]; status: "running" | "done" | "failed";
  sessionId: string | null; version: number; createdAt: number; updatedAt: number;
  /** The person's pick (`runtime/tier`), null: default; the runtime the current session is on, null: not known. */
  model: string | null; sessionRuntime: string | null;
};
type Part = { k: "text" | "step"; v: string };
type Message = {
  id: number; doc: string; role: "user" | "agent"; kind: "text" | "retry"; text: string; parts: Part[];
  status: "done" | "running" | "failed" | "stopped"; error: string | null; detail: string | null; runId: string | null;
  files: string[]; model: string | null; createdAt: number; finishedAt: number | null;
};
/** One runtime/tier pair of this machine (GET api/models). */
type ModelOption = { value: string; runtime: string; tier: string; model: string; unavailable?: string; machine?: string };
type Version = { n: number; at: number; title: string; valid: boolean };
type Pane = "list" | "result" | "convo";

const root = document.documentElement;
const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const save = (key: string, value: string) => {
  try { localStorage.setItem(key, value); } catch { /* private mode: the choice lasts this visit */ }
};
// The inline script in index.html already chose both before the first paint.
let lang: Lang = root.lang.startsWith("zh") ? "zh" : "en";
let theme: Theme = (root.dataset.theme as Theme | undefined) ?? "system";
if (new URLSearchParams(location.search).get("lang")) save("gongwen.lang", lang);

const t = (key: Key, vars: Record<string, string | number> = {}) =>
  (MESSAGES[lang][key] as string).replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] !== undefined ? String(vars[k]) : m));
const errText = (code: string | null | undefined, detail?: string | null) => {
  const key = `err_${code ?? "internal"}` as Key;
  const known = key in MESSAGES.en;
  return t(known ? key : "err_internal", { detail: detail ?? "" }).trim();
};

const ICONS: Record<Theme, string> = {
  system: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  light: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  dark: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
};

// The sheet's own CSS (src/sheet.ts), shared with the print view.
const sheetStyle = document.createElement("style");
sheetStyle.textContent = SHEET_CSS;
document.head.appendChild(sheetStyle);

// ---- state ----
const S = {
  docs: [] as Doc[],
  loaded: false,
  current: null as string | null,
  messages: [] as Message[],
  draft: null as Draft | null,
  draftError: null as string | null,
  /** The doc version the draft above was loaded for. */
  draftVersion: -1,
  versions: [] as Version[],
  showVersions: false,
  /** The version shown instead of the current draft; 0: the current one. */
  viewing: 0,
  viewDraft: null as Draft | null,
  pane: "result" as Pane,
  confirming: false,
  formError: "",
  formErrorDetail: "",
  composerError: "",
  composerErrorDetail: "",
  notice: "",
  sending: false,
  copyNote: "" as "" | "copied" | "copy_failed",
};
/** The Space's model choices for the drafter, when loaded (at 0: not yet). */
const M = { options: [] as ModelOption[], defaultRuntime: null as string | null, at: 0 };
/** The composer's pick per doc until it goes out with a message (the doc's own `model` after that). */
const picks = new Map<string, string>();
/** The form's pick: the last one submitted, kept in storage. */
let formModel = (() => {
  try {
    return localStorage.getItem("gongwen.model") ?? "";
  } catch {
    return "";
  }
})();
let chosen: File[] = [];
let cFiles: File[] = [];
let pendingNotice = "";
let deleting: string | null = null;

const coarse = () => matchMedia("(pointer: coarse)").matches;
const runningMessage = () => [...S.messages].reverse().find((m) => m.role === "agent" && m.status === "running") ?? null;
const clock = (since: number) => {
  const s = Math.max(0, Math.floor((Date.now() - since) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
let ticker: ReturnType<typeof setInterval> | null = null;
function tick() {
  for (const el of document.querySelectorAll<HTMLElement>("[data-since]")) el.textContent = clock(Number(el.dataset.since));
}
function setTicker(on: boolean) {
  if (on && !ticker) ticker = setInterval(tick, 1000);
  else if (!on && ticker) {
    clearInterval(ticker);
    ticker = null;
  }
}

class ApiError extends Error {
  constructor(readonly code: string, readonly detail?: string) {
    super(code);
  }
}
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new ApiError("network");
  }
  const body = (await res.json().catch(() => null)) as ({ ok?: boolean; error?: string; detail?: string } & T) | null;
  if (!res.ok || !body || body.ok === false) throw new ApiError(body?.error ?? "internal", body?.detail);
  return body;
}

const docOf = (id: string | null) => S.docs.find((d) => d.id === id) ?? null;

function relTime(ms: number): string {
  const diff = (ms - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return t("just_now");
  const rtf = new Intl.RelativeTimeFormat(lang === "zh" ? "zh-CN" : "en", { numeric: "auto" });
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day");
  return new Date(ms).toLocaleDateString(lang === "zh" ? "zh-CN" : "en");
}
const stamp = (ms: number) => new Date(ms).toLocaleString(lang === "zh" ? "zh-CN" : "en", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

const openSteps = new Set<number>();

// ---- model choices (from web-slides, as a plain select) ----
const TIERS = ["basic", "junior", "intermediate", "advanced"];
const tierName = (tier: string) => (TIERS.includes(tier) ? t(`tier_${tier}` as Key) : tier);
const runtimeName = (r: string) => r.charAt(0).toUpperCase() + r.slice(1);
const after = (s: string) => (lang === "zh" ? s : ` ${s}`);
const offered = (v: string) => M.options.some((o) => o.value === v && !o.unavailable);
const reasonText = (r: string) => (r === "signed-out" ? t("model_signed_out") : r === "offline" ? t("model_offline") : r);
function pickLabel(v: string): string {
  const o = M.options.find((x) => x.value === v);
  const at = v.indexOf("/");
  return `${runtimeName(o?.runtime ?? v.slice(0, at))} · ${tierName(o?.tier ?? v.slice(at + 1))}`;
}
/** Default first, then one group per runtime; an unavailable option is disabled with its reason; a pick no longer listed stays, marked. */
function modelOptionsHtml(selected: string): string {
  const opt = (value: string, text: string, disabled = false) => `<option value="${escapeHtml(value)}"${value === selected ? " selected" : ""}${disabled ? " disabled" : ""}>${escapeHtml(text)}</option>`;
  let html = opt("", t("model_default"));
  const groups = new Map<string, ModelOption[]>();
  for (const o of M.options) groups.set(runtimeName(o.runtime), [...(groups.get(runtimeName(o.runtime)) ?? []), o]);
  for (const [label, list] of groups) {
    html += `<optgroup label="${escapeHtml(label)}">${list.map((o) => opt(o.value, `${label} · ${tierName(o.tier)}${o.model ? ` · ${o.model}` : ""}${o.unavailable ? after(t("model_unavail", { reason: reasonText(o.unavailable) })) : ""}`, !!o.unavailable)).join("")}</optgroup>`;
  }
  if (selected && !M.options.some((o) => o.value === selected)) html += opt(selected, `${pickLabel(selected)}${M.options.length ? after(t("model_gone")) : ""}`);
  return html;
}
/** A select's options (rewritten only when they change, so an open picker is left alone), value and state. */
function paintModelSelect(sel: HTMLSelectElement, value: string, disabled: boolean) {
  const html = modelOptionsHtml(value);
  if (sel.dataset.sig !== html) {
    sel.innerHTML = html;
    sel.dataset.sig = html;
  }
  if (sel.value !== value) sel.value = value;
  sel.disabled = disabled;
  sel.setAttribute("aria-label", t("model"));
  sel.title = value ? pickLabel(value) : t("model_default");
}
const formPick = () => (formModel && offered(formModel) ? formModel : "");
const chipPick = (d: Doc) => picks.get(d.id) ?? d.model ?? "";

let modelsLoading: Promise<void> | null = null;
function loadModels(): Promise<void> {
  if (modelsLoading) return modelsLoading;
  modelsLoading = (async () => {
    try {
      const r = await api<{ options?: ModelOption[]; defaultRuntime?: string | null }>("api/models");
      M.options = (r.options ?? []).filter((o) => !o.machine);
      M.defaultRuntime = r.defaultRuntime ?? null;
    } catch {
      // the choices stay as they were; Default always works
    }
    M.at = Date.now();
    paintResult();
    paintConvo();
  })().finally(() => (modelsLoading = null));
  return modelsLoading;
}

// ---- painting ----
function kindOptionsHtml(): string {
  const label = (zh: string, en: string) => (lang === "zh" ? zh : `${zh} · ${en}`);
  let html = `<option value="${AUTO_KIND}">${escapeHtml(t("kind_auto"))}</option>`;
  for (const g of KIND_GROUPS) {
    html += `<optgroup label="${escapeHtml(t(`group_${g.id}` as Key))}">${g.kinds.map((k) => `<option value="${escapeHtml(k.zh)}">${escapeHtml(label(k.zh, k.en))}</option>`).join("")}</optgroup>`;
  }
  return html;
}

function paintChrome() {
  root.lang = lang === "zh" ? "zh-CN" : "en";
  document.title = t("title");
  for (const el of document.querySelectorAll<HTMLElement>("[data-i18n]")) el.textContent = t(el.dataset.i18n as Key);
  const langs = $("#langs");
  langs.setAttribute("aria-label", t("language"));
  for (const b of langs.querySelectorAll<HTMLElement>("[data-lang]")) b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
  const button = $<HTMLButtonElement>("#theme");
  button.title = `${t(`theme_${theme}`)} (${t("themeNext")})`;
  button.setAttribute("aria-label", button.title);
  button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[theme]}</svg>`;
  $("#tabs").setAttribute("aria-label", t("tabs"));
  const kind = $<HTMLSelectElement>("#f-kind");
  const keep = kind.value || AUTO_KIND;
  kind.innerHTML = kindOptionsHtml();
  kind.value = keep;
  $<HTMLInputElement>("#f-issuer").placeholder = t("f_issuer_ph");
  $<HTMLInputElement>("#f-recipient").placeholder = t("f_recipient_ph");
  $<HTMLTextAreaElement>("#f-facts").placeholder = t("f_facts_ph");
  $<HTMLTextAreaElement>("#c-text").placeholder = t("composer_ph");
  $<HTMLTextAreaElement>("#c-text").setAttribute("aria-label", t("composer_ph"));
  $("#download").title = t("download_hint");
  $("#print").title = t("print_hint");
  $("#paper").setAttribute("aria-label", t("sheet_label"));
  paintFiles();
}

const X_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
function paintChips(ul: HTMLElement, files: File[]) {
  ul.hidden = !files.length;
  ul.innerHTML = files
    .map((f, i) => `<li class="chip"><span class="name" title="${escapeHtml(f.name)}">${escapeHtml(f.name)}</span><button type="button" data-i="${i}" aria-label="${escapeHtml(t("f_files_remove", { name: f.name }))}">${X_ICON}</button></li>`)
    .join("");
}
function paintFiles() {
  paintChips($("#f-files-list"), chosen);
  paintChips($("#c-files-list"), cFiles);
}
function addFiles(list: File[], files: Iterable<File>) {
  const key = (f: File) => `${f.name}\0${f.size}\0${f.lastModified}`;
  const have = new Set(list.map(key));
  for (const f of files) if (!have.has(key(f))) (have.add(key(f)), list.push(f));
}
function syncFiles() {
  try {
    const dt = new DataTransfer();
    for (const f of chosen) dt.items.add(f);
    $<HTMLInputElement>("#f-files").files = dt.files;
  } catch {
    // no DataTransfer constructor: the submit handler sends the list itself
  }
}

type Field = "kind" | "issuer" | "recipient" | "facts" | "files" | "model";
const FIELD_OF: Record<string, Field> = {
  facts_missing: "facts", facts_too_long: "facts", kind_invalid: "kind", model_invalid: "model", too_many_files: "files", file_too_large: "files", file_type: "files",
};
const FIELDS: Field[] = ["kind", "issuer", "recipient", "facts", "files", "model"];
const fieldOf = (code: string, detail: string): Field | undefined =>
  code === "field_too_long" ? (detail.startsWith("recipient") ? "recipient" : "issuer") : FIELD_OF[code];

function paintFormErrors() {
  const field = fieldOf(S.formError, S.formErrorDetail);
  const text = S.formError ? errText(S.formError, S.formErrorDetail) : "";
  for (const f of FIELDS) {
    const el = $(`#e-${f}`);
    const on = field === f;
    el.hidden = !on;
    el.textContent = on ? text : "";
    const ctl = $(`#f-${f}`);
    if (on) ctl.setAttribute("aria-invalid", "true");
    else ctl.removeAttribute("aria-invalid");
  }
  $("#f-files-pick").classList.toggle("invalid", field === "files");
  const general = $("#form-error");
  general.hidden = !text || !!field;
  general.textContent = text && !field ? text : "";
  const notice = $("#form-notice");
  notice.hidden = !S.notice;
  notice.textContent = S.notice ? errText(S.notice) : "";
}

function showFormError(code: string, detail = "") {
  S.formError = code;
  S.formErrorDetail = detail;
  paintResult();
  const field = fieldOf(code, detail);
  const target = field ? $(`#f-${field}`) : $("#form-error");
  if (field) target.focus({ preventScroll: true });
  (field === "files" ? $("#f-files-pick") : target).scrollIntoView({ block: "center" });
}

function clearFormError() {
  if (!S.formError && !S.notice) return;
  S.formError = "";
  S.formErrorDetail = "";
  S.notice = "";
  paintFormErrors();
}

function paintList() {
  const ul = $("#docs");
  ul.innerHTML = S.docs
    .map((d) => {
      const label = d.status === "running" ? t("mark_running") : d.status === "failed" ? t("mark_failed") : "";
      const mark = label ? `<span class="mark ${d.status}" title="${escapeHtml(label)}"><span class="vh">${escapeHtml(label)}</span></span>` : "";
      return `<li><a href="#/d/${d.id}" data-id="${d.id}" aria-current="${d.id === S.current}"><span class="t" lang="zh-CN">${escapeHtml(d.title || "…")}</span><span class="when">${escapeHtml(relTime(d.createdAt))}</span>${mark}</a></li>`;
    })
    .join("");
  const empty = $("#list-empty");
  empty.hidden = S.docs.length > 0;
  empty.textContent = S.loaded ? t("list_empty") : t("loading");
}

function paintPanes() {
  const main = $("#main");
  const doc = docOf(S.current);
  main.classList.toggle("no-deck", !doc);
  if (!doc && S.pane === "convo") S.pane = "result";
  main.dataset.pane = S.pane;
  for (const b of document.querySelectorAll<HTMLButtonElement>("#tabs [data-pane]")) {
    b.setAttribute("aria-selected", String(b.dataset.pane === S.pane));
    b.disabled = b.dataset.pane === "convo" && !doc;
  }
}

/** The sheet's zoom: the 210 mm sheet (plus its border) scaled to the column's width, never above 1. */
const SHEET_PX = (210 / 25.4) * 96 + 2;
function fitPaper() {
  const wrap = $("#paper-wrap");
  if (wrap.hidden) return;
  const avail = wrap.clientWidth - parseFloat(getComputedStyle(wrap).paddingLeft) - parseFloat(getComputedStyle(wrap).paddingRight);
  const z = Math.max(0.2, Math.min(1, avail / SHEET_PX));
  $("#paper").style.setProperty("--zoom", z.toFixed(4));
}
new ResizeObserver(() => fitPaper()).observe($("#result"));

function versionsHtml(): string {
  if (!S.versions.length) return `<p class="muted small line">${escapeHtml(t("versions_none"))}</p>`;
  const busyNow = !!runningMessage();
  const rows = [`<li aria-current="${S.viewing === 0}"><span class="vt">${escapeHtml(t("version_current"))}</span>${S.viewing ? `<button type="button" class="btn text" data-view="0">${escapeHtml(t("version_view"))}</button>` : ""}</li>`];
  for (const v of S.versions) {
    rows.push(
      `<li aria-current="${S.viewing === v.n}"><span class="vt"><span>${escapeHtml(t("version_label", { n: v.n }))}</span><small>${escapeHtml(stamp(v.at))}</small> <small lang="zh-CN">${escapeHtml(v.title)}</small></span>${
        v.valid ? `<button type="button" class="btn text" data-view="${v.n}">${escapeHtml(t("version_view"))}</button><button type="button" class="btn" data-restore="${v.n}"${busyNow ? " disabled" : ""}>${escapeHtml(t("version_restore"))}</button>` : ""
      }</li>`,
    );
  }
  return `<ul>${rows.join("")}</ul>`;
}

let lastSheet = "";
function paintResult() {
  const doc = docOf(S.current);
  const form = $("#form");
  const toolbar = $("#toolbar");
  const stage = $("#stage");
  const note = $("#stage-note");
  const strip = $("#stage-strip");
  const wrap = $("#paper-wrap");
  if (!doc) {
    form.hidden = false;
    toolbar.hidden = true;
    stage.hidden = true;
    setTicker(false);
    paintFormErrors();
    paintModelSelect($<HTMLSelectElement>("#f-model"), formPick(), S.sending);
    const submit = $<HTMLButtonElement>("#f-submit");
    submit.disabled = S.sending;
    submit.textContent = S.sending ? t("f_sending") : t("f_submit");
    return;
  }
  form.hidden = true;
  toolbar.hidden = false;
  stage.hidden = false;
  $("#doc-title").textContent = doc.title;
  $("#doc-title").title = doc.title;
  $("#doc-title").setAttribute("lang", "zh-CN");
  const shown = S.viewing ? S.viewDraft : S.draft;
  const has = !!shown;
  const q = S.viewing ? `?v=${S.viewing}` : "";
  const download = $<HTMLAnchorElement>("#download");
  const print = $<HTMLAnchorElement>("#print");
  for (const a of [download, print]) a.setAttribute("aria-disabled", String(!has));
  download.href = has ? `api/docs/${doc.id}/docx${q}` : "#";
  print.href = has ? `print/${doc.id}${q}` : "#";
  const copy = $<HTMLButtonElement>("#copy");
  copy.disabled = !has;
  copy.textContent = S.copyNote ? t(S.copyNote) : t("copy");
  const vb = $<HTMLButtonElement>("#versions");
  vb.textContent = S.versions.length ? t("versions_n", { n: S.versions.length }) : t("versions");
  vb.setAttribute("aria-expanded", String(S.showVersions));
  $("#actions").hidden = S.confirming;
  $("#confirm").hidden = !S.confirming;
  const vpanel = $("#vpanel");
  vpanel.hidden = !S.showVersions;
  if (S.showVersions) vpanel.innerHTML = versionsHtml();
  const run = runningMessage();
  const running = doc.status === "running" || !!run;
  const since = run?.createdAt ?? doc.createdAt;
  if (S.viewing) {
    strip.hidden = false;
    strip.className = "stage-strip viewing";
    const v = S.versions.find((x) => x.n === S.viewing);
    strip.innerHTML = `${escapeHtml(t("viewing", { n: S.viewing, when: v ? stamp(v.at) : "" }))}<button type="button" class="btn" data-restore="${S.viewing}"${running ? " disabled" : ""}>${escapeHtml(t("version_restore"))}</button><button type="button" class="btn text" data-view="0">${escapeHtml(t("back_current"))}</button>`;
  } else {
    strip.className = "stage-strip";
    strip.hidden = !(running && has);
    strip.innerHTML = running && has ? `${escapeHtml(t("changing"))} · <span class="clock" data-since="${since}">${clock(since)}</span>` : "";
  }
  if (shown) {
    note.hidden = true;
    note.innerHTML = "";
    wrap.hidden = false;
    const info: string[] = [];
    if (shown.missing.length) info.push(`<p class="missing muted"><b>${escapeHtml(t("missing"))}</b> <span lang="zh-CN">${shown.missing.map(escapeHtml).join("；")}</span></p>`);
    if (shown.notes) info.push(`<p class="muted" lang="zh-CN">${escapeHtml(shown.notes)}</p>`);
    $("#paper-info").innerHTML = info.join("");
    const rh = $<HTMLInputElement>("#redhead");
    rh.checked = doc.redhead;
    rh.disabled = !shown.issuer;
    const html = renderSheet(shown, { redhead: doc.redhead });
    if (html !== lastSheet) {
      $("#paper").innerHTML = html;
      lastSheet = html;
    }
    fitPaper();
  } else {
    wrap.hidden = true;
    lastSheet = "";
    $("#paper").innerHTML = "";
    note.hidden = false;
    const last = [...S.messages].reverse().find((m) => m.role === "agent");
    if (running) {
      const parts = run?.parts ?? [];
      const lastStep = parts.length ? parts[parts.length - 1]!.v.replace(/\s+/g, " ").trim() : "";
      note.innerHTML = `<div class="progress"><p class="lead">${escapeHtml(t("writing"))}</p><p class="clock" data-since="${since}">${clock(since)}</p><p class="muted small">${escapeHtml(t("writing_note"))}</p>${lastStep ? `<p class="muted small last" title="${escapeHtml(lastStep)}">${escapeHtml(lastStep)}</p>` : ""}</div>`;
    } else if (S.draftError) {
      note.innerHTML = `<div class="progress"><p class="muted">${escapeHtml(t("invalid_draft", { detail: S.draftError }))}</p><button type="button" class="btn" data-retry="1">${escapeHtml(t("retry"))}</button></div>`;
    } else {
      note.innerHTML = `<p class="muted">${escapeHtml(last && last.status === "failed" ? t("no_draft_failed") : t("no_draft"))}</p>`;
    }
  }
  setTicker(running);
}

function metaLine(doc: Doc): string {
  const bits = [doc.kind === "auto" ? t("meta_auto") : doc.kind];
  if (doc.issuer) bits.push(doc.issuer);
  if (doc.recipient) bits.push(`→ ${doc.recipient}`);
  bits.push(t(`meta_${doc.length}` as Key));
  if (doc.redhead) bits.push(t("meta_redhead"));
  const later = new Set(S.messages.slice(1).flatMap((m) => m.files ?? []));
  const first = doc.uploads.filter((n) => !later.has(n));
  if (first.length) bits.push(first.join(", "));
  return bits.join(" · ");
}

function messageHtml(m: Message, doc: Doc, first: boolean, isLast: boolean): string {
  if (m.role === "user") {
    if (m.kind === "retry") return `<div class="msg user retry-mark"><div class="who">${escapeHtml(t("you"))}</div><div class="body">${escapeHtml(t("retry_sent"))}</div></div>`;
    const files = !first && m.files?.length ? `<div class="files">${escapeHtml(m.files.join(", "))}</div>` : "";
    return `<div class="msg user"><div class="who">${escapeHtml(t("you"))}</div><div class="body">${escapeHtml(m.text)}</div>${first ? `<div class="meta">${escapeHtml(metaLine(doc))}</div>` : ""}${files}</div>`;
  }
  let body = "";
  if (m.status === "running") {
    body = m.parts.map((p) => (p.k === "text" ? `<div class="md">${renderMarkdown(p.v)}</div>` : `<div class="step">${escapeHtml(p.v)}</div>`)).join("");
    if (!m.parts.length || m.parts[m.parts.length - 1]!.k === "text") body += `<div class="step">${escapeHtml(t("working"))}</div>`;
  } else {
    const steps = m.parts.filter((p) => p.k === "step");
    const texts = m.parts.filter((p) => p.k === "text");
    const last = texts[texts.length - 1];
    if (steps.length || texts.length > 1) {
      const inner = m.parts.filter((p) => p !== last).map((p) => (p.k === "text" ? `<div class="md">${renderMarkdown(p.v)}</div>` : `<div class="step">${escapeHtml(p.v)}</div>`)).join("");
      body += `<details data-id="${m.id}"${openSteps.has(m.id) ? " open" : ""}><summary>${escapeHtml(t("steps", { n: steps.length }))}</summary>${inner}</details>`;
    }
    if (last) body += `<div class="md">${renderMarkdown(last.v)}</div>`;
    if (m.status === "stopped") body += `<div class="note">${escapeHtml(t("stopped"))}</div>`;
    if (m.status === "failed") body += `<div class="note">${escapeHtml(errText(m.error, m.detail))}</div>`;
    if (isLast && (m.status === "failed" || m.status === "stopped")) body += `<button type="button" class="btn retry" data-retry="1">${escapeHtml(t("retry"))}</button>`;
  }
  // "公文拟稿 · claude · 中级": what the turn was asked to run on.
  const at = m.model ? m.model.indexOf("/") : -1;
  const on = m.model && at > 0 ? ` · ${m.model.slice(0, at)} · ${tierName(m.model.slice(at + 1))}` : "";
  return `<div class="msg agent"><div class="who">${escapeHtml(t("agent") + on)}</div>${body}</div>`;
}

function paintConvo() {
  const doc = docOf(S.current);
  if (!doc) return;
  const box = $("#messages");
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  box.innerHTML = S.messages.map((m, i) => messageHtml(m, doc, i === 0, i === S.messages.length - 1)).join("");
  if (atBottom) box.scrollTop = box.scrollHeight;
  const running = S.messages.some((m) => m.status === "running");
  $("#c-stop").hidden = !running;
  const send = $<HTMLButtonElement>("#c-send");
  send.disabled = running || S.sending;
  const busyNow = running || S.sending;
  const value = chipPick(doc);
  paintModelSelect($<HTMLSelectElement>("#c-model"), value, busyNow);
  const rt = value ? value.slice(0, value.indexOf("/")) : M.defaultRuntime;
  const note = $("#c-model-note");
  note.hidden = !(doc.sessionId && doc.sessionRuntime && rt && rt !== doc.sessionRuntime);
  note.textContent = note.hidden ? "" : t("model_switch_note");
  const attach = $("#c-attach");
  attach.classList.toggle("disabled", busyNow);
  $<HTMLInputElement>("#c-files").disabled = busyNow;
  attach.title = `${t("attach")} · ${t("f_files_note")}`;
  $("#c-files").setAttribute("aria-label", t("attach"));
  for (const b of $("#c-files-list").querySelectorAll<HTMLButtonElement>("button[data-i]")) b.disabled = busyNow;
  for (const b of $("#messages").querySelectorAll<HTMLButtonElement>("button[data-retry]")) b.disabled = busyNow;
  const err = $("#c-error");
  const errLine = S.composerError ? errText(S.composerError, S.composerErrorDetail) : "";
  err.hidden = !errLine;
  err.textContent = errLine;
  const hint = $("#c-hint");
  const hintLine = errLine ? "" : running ? t("composer_wait") : coarse() ? "" : t("composer_hint");
  hint.hidden = !hintLine;
  hint.textContent = hintLine;
}

function paint() {
  paintChrome();
  paintList();
  paintPanes();
  paintResult();
  paintConvo();
}
function repaint() {
  paintList();
  paintPanes();
  paintResult();
  paintConvo();
}

// ---- data ----
async function loadDocs() {
  try {
    const r = await api<{ docs: Doc[] }>("api/docs");
    S.docs = r.docs;
  } catch {
    // the list stays as it was
  }
  S.loaded = true;
}

type DocBody = { doc: Doc; messages: Message[]; draft: Draft | null; draftError: string | null; versions: Version[] };
function take(r: DocBody) {
  upsertDoc(r.doc);
  S.messages = r.messages;
  S.draft = r.draft;
  S.draftError = r.draftError;
  S.draftVersion = r.doc.version;
  S.versions = r.versions;
  if (S.viewing && !S.versions.some((v) => v.n === S.viewing)) (S.viewing = 0), (S.viewDraft = null);
}

/** A new version of the current doc: its draft and versions again. */
let draftLoading: Promise<void> | null = null;
function loadDraft(id: string): Promise<void> {
  if (draftLoading) return draftLoading;
  draftLoading = (async () => {
    try {
      const r = await api<DocBody>(`api/docs/${id}`);
      if (S.current === id) take(r);
    } catch {
      // the next event or refresh tries again
    }
    repaint();
  })().finally(() => (draftLoading = null));
  return draftLoading;
}

function leaveGoneDoc() {
  pendingNotice = "not_found";
  location.hash = "#/";
}

async function openDoc(id: string | null) {
  if (id !== S.current) {
    cFiles = [];
    S.viewing = 0;
    S.viewDraft = null;
    S.showVersions = false;
    S.draft = null;
    S.draftError = null;
    S.versions = [];
    S.draftVersion = -1;
  }
  S.current = id;
  S.confirming = false;
  S.composerError = "";
  S.messages = [];
  S.notice = pendingNotice;
  pendingNotice = "";
  if (id && docOf(id)) paint();
  if (id) {
    try {
      const r = await api<DocBody>(`api/docs/${id}`);
      if (S.current !== id) return;
      take(r);
    } catch (e) {
      if (e instanceof ApiError && e.code === "not_found" && S.current === id) {
        S.docs = S.docs.filter((d) => d.id !== id);
        leaveGoneDoc();
        return;
      }
    }
  }
  paint();
  const box = $("#messages");
  box.scrollTop = box.scrollHeight;
}

let refreshing: Promise<void> | null = null;
function refresh(): Promise<void> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    await loadDocs();
    const id = S.current;
    if (id) {
      try {
        const r = await api<DocBody>(`api/docs/${id}`);
        if (S.current === id) take(r);
      } catch (e) {
        if (e instanceof ApiError && e.code === "not_found" && S.current === id) leaveGoneDoc();
      }
    }
    repaint();
  })().finally(() => (refreshing = null));
  return refreshing;
}

function upsertDoc(d: Doc) {
  const i = S.docs.findIndex((x) => x.id === d.id);
  if (i >= 0) S.docs[i] = d;
  else S.docs.unshift(d);
  S.docs.sort((a, b) => b.createdAt - a.createdAt);
}

function upsertMessage(m: Message) {
  if (m.doc !== S.current) return;
  const i = S.messages.findIndex((x) => x.id === m.id);
  if (i >= 0) S.messages[i] = m;
  else S.messages.push(m);
}

function route() {
  const m = /^#\/d\/([a-z0-9]{12})$/.exec(location.hash);
  const id = m ? m[1]! : null;
  if (id !== S.current || !id) void openDoc(id);
}

let live: EventSource | null = null;
let liveRetry: ReturnType<typeof setTimeout> | null = null;
function openLive() {
  live = new EventSource("api/live");
  live.onerror = () => {
    if (!live || live.readyState !== EventSource.CLOSED || liveRetry) return;
    live.close();
    liveRetry = setTimeout(() => {
      liveRetry = null;
      openLive();
    }, 3000);
  };
  live.onmessage = (e) => {
    let ev: { type: string; doc?: Doc; message?: Message; id?: string };
    try {
      ev = JSON.parse(e.data);
    } catch {
      return;
    }
    if (ev.type === "doc" && ev.doc) {
      upsertDoc(ev.doc);
      if (ev.doc.id === S.current && ev.doc.version !== S.draftVersion) void loadDraft(ev.doc.id);
    } else if (ev.type === "message" && ev.message) {
      upsertMessage(ev.message);
      // A finished turn may have changed what Retry and the versions show.
      if (ev.message.doc === S.current && ev.message.status !== "running" && ev.message.role === "agent") void loadDraft(ev.message.doc);
    } else if (ev.type === "gone" && ev.id) {
      S.docs = S.docs.filter((d) => d.id !== ev.id);
      if (S.current === ev.id) {
        if (deleting === ev.id) location.hash = "#/";
        else leaveGoneDoc();
      }
    }
    repaint();
  };
  live.onopen = () => void refresh();
}

const busy = () => S.docs.some((d) => d.status === "running") || S.messages.some((m) => m.status === "running");
setInterval(() => {
  if (busy()) void refresh();
}, 10_000);
let wakeTimer: ReturnType<typeof setTimeout> | null = null;
const wake = () => {
  if (wakeTimer) clearTimeout(wakeTimer);
  wakeTimer = setTimeout(() => {
    wakeTimer = null;
    void refresh();
  }, 250);
};
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") wake();
});
window.addEventListener("online", wake);
window.addEventListener("focus", wake);

// ---- events ----
// In the system bar the panel's language and theme hold, and change while the page is open.
addEventListener("space-bar", (e) => {
  const panel = (e as CustomEvent<{ lang: Lang; theme: Theme }>).detail;
  lang = panel.lang;
  theme = panel.theme;
  paint();
});
$("#langs").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>("[data-lang]");
  if (!b) return;
  lang = b.dataset.lang as Lang;
  save("gongwen.lang", lang);
  paint();
});
$("#theme").addEventListener("click", () => {
  theme = ({ system: "light", light: "dark", dark: "system" } as const)[theme];
  if (theme === "system") delete root.dataset.theme;
  else root.dataset.theme = theme;
  save("gongwen.theme", theme);
  paintChrome();
});
$("#tabs").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-pane]");
  if (!b || b.disabled) return;
  S.pane = b.dataset.pane as Pane;
  paintPanes();
  fitPaper();
});
$("#new").addEventListener("click", () => {
  S.pane = "result";
  if (location.hash === "#/" || !location.hash) void openDoc(null);
  else location.hash = "#/";
});
$("#docs").addEventListener("click", (e) => {
  const a = (e.target as HTMLElement).closest<HTMLAnchorElement>("a[data-id]");
  if (a) S.pane = "result";
});
$("#f-files").addEventListener("change", () => {
  addFiles(chosen, Array.from($<HTMLInputElement>("#f-files").files ?? []));
  syncFiles();
  paintFiles();
});
$("#f-files-list").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-i]");
  if (!b) return;
  const i = Number(b.dataset.i);
  chosen.splice(i, 1);
  syncFiles();
  paintFiles();
  clearFormError();
  const next = $("#f-files-list").querySelectorAll<HTMLButtonElement>("button[data-i]");
  (next[Math.min(i, next.length - 1)] ?? $("#f-files")).focus();
});
for (const type of ["input", "change"]) $("#form").addEventListener(type, () => clearFormError());

$("#messages").addEventListener("toggle", (e) => {
  const d = e.target as HTMLDetailsElement;
  const id = Number(d.dataset.id);
  if (d.open) openSteps.add(id);
  else openSteps.delete(id);
}, true);

$<HTMLFormElement>("#form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (S.sending) return;
  const form = e.target as HTMLFormElement;
  const fd = new FormData(form);
  fd.delete("files");
  for (const f of chosen) fd.append("files", f);
  S.notice = "";
  if (!String(fd.get("facts") ?? "").trim()) return showFormError("facts_missing");
  S.formError = "";
  S.sending = true;
  paintResult();
  try {
    const r = await api<{ doc: Doc }>("api/docs", { method: "POST", body: fd });
    formModel = String(fd.get("model") ?? "");
    save("gongwen.model", formModel);
    upsertDoc(r.doc);
    form.reset();
    chosen = [];
    paintFiles();
    S.sending = false;
    location.hash = `#/d/${r.doc.id}`;
  } catch (err) {
    S.sending = false;
    showFormError(err instanceof ApiError ? err.code : "internal", err instanceof ApiError ? err.detail ?? "" : "");
  }
});

$<HTMLFormElement>("#composer").addEventListener("submit", async (e) => {
  e.preventDefault();
  const box = $<HTMLTextAreaElement>("#c-text");
  const text = box.value.trim();
  if (!S.current || S.sending) return;
  if (!text) {
    S.composerError = "message_empty";
    paintConvo();
    return;
  }
  const id = S.current;
  // The select's value goes with every message ("" = back to default).
  const model = $<HTMLSelectElement>("#c-model").value;
  let body: BodyInit;
  const headers: Record<string, string> = {};
  if (cFiles.length) {
    const fd = new FormData();
    fd.set("text", text);
    fd.set("model", model);
    for (const f of cFiles) fd.append("files", f, f.name);
    body = fd;
  } else {
    headers["content-type"] = "application/json";
    body = JSON.stringify({ text, model });
  }
  S.sending = true;
  S.composerError = "";
  S.composerErrorDetail = "";
  paintConvo();
  try {
    const r = await api<{ message: Message }>(`api/docs/${id}/messages`, { method: "POST", headers, body });
    upsertMessage(r.message);
    box.value = "";
    if (S.current === id) cFiles = [];
    picks.delete(id);
    const d = docOf(id);
    if (d) d.model = model || null;
    paintFiles();
  } catch (err) {
    S.composerError = err instanceof ApiError ? err.code : "internal";
    S.composerErrorDetail = err instanceof ApiError ? err.detail ?? "" : "";
  }
  S.sending = false;
  paintConvo();
});
$<HTMLTextAreaElement>("#c-text").addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.isComposing || e.keyCode === 229) return;
  const force = e.metaKey || e.ctrlKey;
  if (!force && (e.shiftKey || e.altKey || coarse())) return;
  e.preventDefault();
  if (!$<HTMLButtonElement>("#c-send").disabled) $<HTMLFormElement>("#composer").requestSubmit();
});
const composerBusy = () => S.sending || S.messages.some((m) => m.status === "running");
function addComposerFiles(files: File[]) {
  if (!files.length || composerBusy()) return;
  addFiles(cFiles, files);
  S.composerError = "";
  paintFiles();
  paintConvo();
}
$("#c-files").addEventListener("change", () => {
  const input = $<HTMLInputElement>("#c-files");
  addComposerFiles(Array.from(input.files ?? []));
  input.value = "";
});
$("#c-files-list").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-i]");
  if (!b) return;
  cFiles.splice(Number(b.dataset.i), 1);
  paintFiles();
  paintConvo();
});
$("#c-stop").addEventListener("click", async () => {
  if (!S.current) return;
  await api(`api/docs/${S.current}/stop`, { method: "POST" }).catch(() => {});
});

async function retry() {
  const id = S.current;
  if (!id || composerBusy()) return;
  S.sending = true;
  S.composerError = "";
  paintConvo();
  try {
    const r = await api<{ message: Message }>(`api/docs/${id}/retry`, { method: "POST" });
    upsertMessage(r.message);
  } catch (err) {
    S.composerError = err instanceof ApiError ? err.code : "internal";
    S.composerErrorDetail = err instanceof ApiError ? err.detail ?? "" : "";
  }
  S.sending = false;
  repaint();
}

async function viewVersion(n: number) {
  const id = S.current;
  if (!id) return;
  if (!n) {
    S.viewing = 0;
    S.viewDraft = null;
    paintResult();
    return;
  }
  try {
    const r = await api<{ draft: Draft | null }>(`api/docs/${id}/draft?v=${n}`);
    if (S.current !== id || !r.draft) return;
    S.viewing = n;
    S.viewDraft = r.draft;
  } catch (err) {
    S.composerError = err instanceof ApiError ? err.code : "internal";
  }
  repaint();
}

async function restore(n: number) {
  const id = S.current;
  if (!id) return;
  try {
    const r = await api<{ doc: Doc; versions: Version[] }>(`api/docs/${id}/versions/${n}/restore`, { method: "POST" });
    S.viewing = 0;
    S.viewDraft = null;
    upsertDoc(r.doc);
    S.versions = r.versions;
    await loadDraft(id);
  } catch (err) {
    S.composerError = err instanceof ApiError ? err.code : "internal";
    S.composerErrorDetail = err instanceof ApiError ? err.detail ?? "" : "";
    repaint();
  }
}

// Retry, View and Restore buttons live in repainted HTML: one delegated handler.
document.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-retry], button[data-view], button[data-restore]");
  if (!el || el.disabled) return;
  if (el.dataset.retry) void retry();
  else if (el.dataset.view !== undefined) void viewVersion(Number(el.dataset.view));
  else if (el.dataset.restore) void restore(Number(el.dataset.restore));
});

$("#versions").addEventListener("click", () => {
  S.showVersions = !S.showVersions;
  paintResult();
});
$<HTMLInputElement>("#redhead").addEventListener("change", async (e) => {
  const id = S.current;
  if (!id) return;
  const on = (e.target as HTMLInputElement).checked;
  try {
    const r = await api<{ doc: Doc }>(`api/docs/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ redhead: on }) });
    upsertDoc(r.doc);
  } catch {
    // the box goes back to the stored value below
  }
  paintResult();
});

let copyTimer: ReturnType<typeof setTimeout> | null = null;
$("#copy").addEventListener("click", async () => {
  const d = S.viewing ? S.viewDraft : S.draft;
  if (!d) return;
  const text = plainText(d);
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    // no clipboard API here (an insecure context or a refused permission): the old way
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
  }
  S.copyNote = ok ? "copied" : "copy_failed";
  paintResult();
  if (copyTimer) clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {
    S.copyNote = "";
    paintResult();
  }, 1800);
});
$("#delete").addEventListener("click", () => {
  S.confirming = true;
  paintResult();
  $<HTMLButtonElement>("#delete-no").focus();
});
$("#delete-no").addEventListener("click", () => {
  S.confirming = false;
  paintResult();
});
$("#delete-yes").addEventListener("click", async () => {
  const id = S.current;
  if (!id) return;
  deleting = id;
  try {
    await api(`api/docs/${id}`, { method: "DELETE" });
    S.docs = S.docs.filter((d) => d.id !== id);
    location.hash = "#/";
  } catch (err) {
    deleting = null;
    S.confirming = false;
    S.composerError = err instanceof ApiError ? err.code : "internal";
    paint();
  }
});

$<HTMLSelectElement>("#c-model").addEventListener("change", (e) => {
  if (S.current) picks.set(S.current, (e.target as HTMLSelectElement).value);
  paintConvo();
});
$<HTMLSelectElement>("#f-model").addEventListener("change", (e) => {
  formModel = (e.target as HTMLSelectElement).value;
});
// Choices older than 30 s are asked for again when a picker is about to open.
for (const sel of ["#f-model", "#c-model"]) {
  for (const type of ["focus", "pointerdown"]) $(sel).addEventListener(type, () => {
    if (Date.now() - M.at > 30_000) void loadModels();
  });
}

window.addEventListener("hashchange", route);
setInterval(paintList, 60_000);
paint();
void loadModels();
await loadDocs();
route();
if (!location.hash.startsWith("#/d/")) paint();
openLive();
