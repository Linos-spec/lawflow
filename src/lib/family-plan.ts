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

// Split candidate events only. Human review supplies every calendar date.
export function reported(text: string | null) {
  return (text || "")
    .split(
      /(?:[.!?]\s+(?=[A-Z])|[;\n]+|,\s*(?!\d{4}\b)(?=(?:[A-Za-z]+\s+){0,3}(?:hearing|conference|trial|disclosure|deadline|filing|mediation|meeting|\d{1,2}\/|\d{4}-|[a-z]{3,9}\s+\d)\b)|\s+and\s+(?=(?:trial|hearing|disclosure|filing|conference)\b))/i,
    )
    .map((s) => s.trim())
    .filter(Boolean);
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
