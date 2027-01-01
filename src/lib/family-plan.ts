import { z } from "zod";
export const roles = [
  "Child",
  "Parent",
  "Guardian",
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
export const planSchema = z.object({
  parties: z
    .array(
      z.object({
        role: z.enum(roles),
        name: z.string().trim().min(1).max(200),
      }),
    )
    .max(100),
  documents: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(160),
        status: z.enum(progress),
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
