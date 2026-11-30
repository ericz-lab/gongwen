/**
 * The kinds of document the form offers, taken from the skill's own tables (SKILL.md "Document-Type
 * Decision": "Formal Official Documents" and "Practical Government Writing"). The second table is
 * split in two groups here, routine writing and speeches/publicity, so the select stays readable.
 * Shared by the server (validation, the prompt) and the page (the select). `en` is a gloss for the
 * English page; the document itself is always Chinese.
 */
export type Kind = { zh: string; en: string };
export type KindGroup = { id: "statutory" | "routine" | "speech"; kinds: Kind[] };

export const AUTO_KIND = "auto";

export const KIND_GROUPS: KindGroup[] = [
  {
    id: "statutory",
    kinds: [
      { zh: "通知", en: "Notice" },
      { zh: "通报", en: "Circular" },
      { zh: "报告", en: "Report" },
      { zh: "请示", en: "Request for instructions" },
      { zh: "批复", en: "Reply to a request" },
      { zh: "函", en: "Letter" },
      { zh: "纪要", en: "Minutes" },
      { zh: "决定", en: "Decision" },
      { zh: "通告", en: "Public notice" },
      { zh: "公告", en: "Announcement" },
      { zh: "意见", en: "Opinions" },
      { zh: "议案", en: "Motion" },
    ],
  },
  {
    id: "routine",
    kinds: [
      { zh: "工作方案", en: "Work plan for a task" },
      { zh: "工作计划", en: "Work plan for a period" },
      { zh: "工作总结", en: "Work summary" },
      { zh: "简报/信息稿", en: "Bulletin" },
      { zh: "汇报材料", en: "Briefing material" },
      { zh: "调研报告", en: "Research report" },
      { zh: "信访回复", en: "Reply to a petition" },
      { zh: "政策解读", en: "Policy explainer" },
    ],
  },
  {
    id: "speech",
    kinds: [
      { zh: "讲话稿/发言稿", en: "Speech" },
      { zh: "表态发言", en: "Statement of commitment" },
      { zh: "倡议书", en: "Proposal to act" },
      { zh: "宣传稿", en: "Publicity article" },
      { zh: "公开信", en: "Open letter" },
      { zh: "感谢信", en: "Letter of thanks" },
      { zh: "理论评论", en: "Commentary" },
    ],
  },
];

export const ALL_KINDS: string[] = KIND_GROUPS.flatMap((g) => g.kinds.map((k) => k.zh));

/** 上行 / 下行 / 平行 / 面向公众, or not given. */
export const RELATIONS = ["up", "down", "parallel", "public", "unsure"] as const;
export type Relation = (typeof RELATIONS)[number];
export const RELATION_ZH: Record<Relation, string> = { up: "上行文", down: "下行文", parallel: "平行文", public: "面向公众", unsure: "" };

export const LENGTHS = ["short", "standard", "long"] as const;
export type Length = (typeof LENGTHS)[number];
