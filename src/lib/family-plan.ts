import { z } from "zod";
export const roles = [
  "Child",
  "Parent",
  "Former spouse",
  "Guardian",
  "Related proceeding",
  "Opposing party",
  "Counsel",
  "Other",
] as const;
export const progress = [
  "Outstanding",
  "Requested",
  "Received",
  "Reviewed",
  "Not applicable",
] as const;
export const categories = [
  "Parenting exchange",
  "Holiday",
  "Vacation",
  "Income",
  "Expense",
  "Asset",
  "Liability",
  "Court order",
  "Support due",
  "Support paid",
  "Case event",
] as const;
export const planSchema = z.object({
  holidayPriority: z.boolean().optional(),
  jurisdiction: z.string().max(160).optional(),
  clauses: z.record(z.string(), z.string().max(10000)).optional(),
  handoffHistory: z
    .array(
      z.object({
        status: z.string(),
        by: z.string().optional(),
        at: z.string().optional(),
      }),
    )
    .optional(),
  handoffBy: z.string().optional(),
  handoffAt: z.string().optional(),
  handoff: z
    .enum([
      "Awaiting client",
      "Identity verified",
      "Access delivered",
      "Access confirmed",
    ])
    .optional(),
  records: z
    .array(
      z
        .object({
          kind: z.enum(categories),
          childId: z.string().uuid().optional(),
          parent: z.string().max(150).optional(),
          skip: z.array(z.string().date()).max(500).optional(),
          title: z.string().trim().min(1).max(300),
          date: z.string().date(),
          amount: z.string().regex(/^([0-9]{1,10}(\.[0-9]{1,2})?)?$/),
          repeat: z.enum([
            "Once",
            "Weekly",
            "Every two weeks",
            "Monthly",
            "Yearly",
          ]),
          until: z.union([z.literal(""), z.string().date()]),
          done: z.boolean(),
          details: z.string().max(1000),
        })
        .refine(
          (v) =>
            (v.repeat === "Once" && v.kind !== "Vacation") ||
            !v.until ||
            v.until >= v.date,
        )
        .refine(
          (v) =>
            ![
              "Income",
              "Expense",
              "Asset",
              "Liability",
              "Support due",
              "Support paid",
            ].includes(v.kind) || !!v.amount,
        ),
    )
    .max(500)
    .optional(),
  parties: z
    .array(
      z.object({
        childId: z.string().uuid().optional(),
        role: z.enum(roles),
        aliases: z.string().max(500).optional(),
        relationship: z.string().max(300).optional(),
        name: z.string().trim().min(1).max(200),
      }),
    )
    .max(100),
  documents: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(160),
        status: z.enum(progress),
        documentId: z.string().optional(),
        versionId: z.string().optional(),
        reviewHistory: z
          .array(
            z.object({
              version: z.string(),
              status: z.string(),
              at: z.string(),
            }),
          )
          .optional(),
        reviewer: z.string().optional(),
        due: z.union([z.string().date(), z.literal("")]).optional(),
      }),
    )
    .max(100),
});
export type Plan = z.infer<typeof planSchema>;
export function initialPlan(subtype?: string | null): Plan {
  const documents = [
    "Current orders and hearing notices",
    "Financial disclosures",
    "Income and expense records",
  ];
  if (/custody|divorce|parenting/i.test(subtype || ""))
    documents.push("Parenting plan and proposed schedule");
  return {
    parties: [],
    documents: documents.map((name) => ({ name, status: "Outstanding" })),
  };
}
export function subtypeOf(answers: unknown) {
  const value = (answers as { familyMatter?: unknown } | null)?.familyMatter;
  return typeof value === "string" ? value.trim().slice(0, 100) || null : null;
}

// Keep the source wording. Recognition creates review items, never events.
const months = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];
const monthName =
  /(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?/
    .source;
const dayNumber = /\d{1,2}(?:st|nd|rd|th)?/.source;
const written =
  "(?:" +
  monthName +
  "\\s+" +
  dayNumber +
  "|" +
  dayNumber +
  "\\s+" +
  monthName +
  ")(?:,?\\s+\\d{4})?";
const numeric =
  /(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}(?:[-/](?:\d{4}|\d{2}))?)/
    .source;
const datePattern = new RegExp(
  "\\b(?:" + written + "|" + numeric + ")\\b",
  "gi",
);
export function dateMismatch(source: string, date: string) {
  const token = source.match(datePattern)?.[0];
  if (!token || !date) return false;
  const [year, month, day] = date.split("-").map(Number);
  const nums = token.match(/\d+/g)!.map(Number);
  const label = token.match(/[a-z]{3,}/i)?.[0];
  if (label)
    return (
      months.indexOf(label.slice(0, 3).toLowerCase()) + 1 !== month ||
      nums[0] !== day ||
      !!(nums[1] && nums[1] !== year)
    );
  const [a, b, c] = nums;
  if (a > 999) return a !== year || b !== month || c !== day;
  return (
    !!(c && c !== year && c !== year % 100) ||
    !((a === month && b === day) || (b === month && a === day))
  );
}
function expand(line: string) {
  const found = [...line.matchAll(datePattern)];
  if (found.length < 2) return [line];
  const parts: string[] = [];
  let start = 0;
  for (let i = 1; i < found.length; i++) {
    const prev = found[i - 1],
      end = prev.index! + prev[0].length;
    const gap = line.slice(end, found[i].index);
    const pivot = /[,;]\s*|\s+(?:with|and|then|or)\s+|(?<=[.!?])\s+/i.exec(gap);
    const cut = pivot ? end + pivot.index + pivot[0].length : found[i].index!;
    parts.push(line.slice(start, cut).trim().replace(/,$/, ""));
    start = cut;
  }
  return [...parts, line.slice(start).trim()];
}
export function reviewItems(
  text: string | null,
  owners: string[] = [],
  fallback = "",
) {
  return (text || "").split(/[;\n]+/).flatMap((line, i) =>
    line.trim()
      ? line
          .trim()
          .split(
            /(?<=[.!?])\s+(?=(?:hearing|court|file|serve|trial|disclosure|conference|mediation|submit|deadline|meeting|filing|submissions)\b)/i,
          )
          .flatMap(expand)
          .map((source) => ({ source, owner: owners[i] || fallback }))
      : [],
  );
}
export function reported(text: string | null) {
  return reviewItems(text).map((v) => v.source);
}

export function withOpponents(plan: Plan, names: string[]): Plan {
  const extra = names.filter(
    (n) =>
      !plan.parties.some((p) => p.role === "Opposing party" && p.name === n),
  );
  return {
    ...plan,
    parties: [
      ...plan.parties,
      ...extra.map((name) => ({ role: "Opposing party" as const, name })),
    ],
  };
}
