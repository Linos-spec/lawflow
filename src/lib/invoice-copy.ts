import { formatCurrency, formatDate } from "./utils";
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

export const invoicePlaceholders = {
  invoiceNumber: "Invoice number",
  clientName: "Client name",
  invoiceAmount: "Invoice amount",
  dueDate: "Due date",
  firmName: "Firm name",
};

type InvoiceContext = {
  firm: FirmEmailDefaults & { name: string };
  client: { name: string };
  invoiceNumber: string;
  totalAmount: { toString(): string };
  dueDate: Date | null;
};

export function resolveInvoiceCopy({
  firm,
  client,
  invoiceNumber,
  totalAmount,
  dueDate,
}: InvoiceContext): InvoiceCopy {
  const clean = (value: string) =>
    value.replace(/[\p{Cc}\u2028\u2029]+/gu, " ").trim();
  const values: Record<keyof typeof invoicePlaceholders, string> = {
    invoiceNumber: clean(invoiceNumber),
    clientName: clean(client.name) || "Client",
    invoiceAmount: formatCurrency(totalAmount.toString()),
    dueDate: dueDate ? formatDate(dueDate.toISOString()) : "Not set",
    firmName: clean(firm.name) || "Our firm",
  };
  // Replace only template tokens. Names may themselves contain braces or dollar signs.
  const expand = (value: string) =>
    value.replace(/\{([A-Za-z]+)\}/g, (token, key: string) =>
      Object.hasOwn(values, key) ? values[key as keyof typeof values] : token,
    );
  return {
    subject: expand(firm.invoiceEmailSubject || defaultSubject),
    message: expand(firm.invoiceEmailMessage || ""),
  };
}
