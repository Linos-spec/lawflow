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

export const defaultSubject = "Invoice {invoiceNumber}";

export const firmEmailFields = {
  invoiceEmailSubject: invoiceCopy.shape.subject.or(z.literal("")).nullish(),
  invoiceEmailMessage: invoiceCopy.shape.message.nullish(),
};

export type FirmEmailDefaults = {
  invoiceEmailSubject?: string | null;
  invoiceEmailMessage?: string | null;
};

export function resolveInvoiceCopy(
  firm: FirmEmailDefaults,
  invoiceNumber: string,
): InvoiceCopy {
  const number = invoiceNumber.replace(/[\p{Cc}\u2028\u2029]/gu, " ");
  const expand = (value: string) =>
    value.replaceAll("{invoiceNumber}", () => number);
  return {
    subject: expand(firm.invoiceEmailSubject || defaultSubject),
    message: expand(firm.invoiceEmailMessage || ""),
  };
}
