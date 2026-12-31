import { z } from "zod";

export const subjectLimit = 160;
export const messageLimit = 4000;

export const invoiceCopy = z
  .object({
    subject: z
      .string()
      .max(subjectLimit)
      .regex(/^[^\p{Cc}\u2028\u2029]+$/u)
      .trim()
      .min(1),
    message: z
      .string()
      .max(messageLimit)
      .transform((value) => value.replace(/\r\n?/g, "\n").trim()),
  })
  .strict();

export type InvoiceCopy = z.infer<typeof invoiceCopy>;
