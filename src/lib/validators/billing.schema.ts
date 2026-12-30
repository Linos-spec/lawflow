import { z } from "zod";
import Decimal from "decimal.js";

export const createBillingSchema = z.object({
  clientId: z.string().min(1),
  caseId: z.string().min(1),
  billingType: z.enum(["HOURLY", "FLAT_FEE", "CONTINGENCY"]).default("HOURLY"),
  dueDate: z.string().datetime(),
  notes: z.string().optional(),
  lineItems: z
    .array(
      z.object({
        description: z.string().trim().min(1),
        quantity: z
          .number()
          .positive()
          .lt(1e8)
          .refine((n) => new Decimal(n).decimalPlaces() <= 2),
        rate: z
          .number()
          .nonnegative()
          .finite()
          .refine((n) => new Decimal(n).decimalPlaces() <= 4),
      }),
    )
    .min(1),
});
export type CreateBillingInput = z.infer<typeof createBillingSchema>;
