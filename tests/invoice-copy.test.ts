import test from "node:test";
import assert from "node:assert/strict";
import { resolveInvoiceCopy, invoiceCopy } from "../src/lib/invoice-copy";

const context = {
  firm: { name: "Miller & Co." },
  client: { name: "Sam Lee" },
  invoiceNumber: "INV-1001",
  totalAmount: "1500.50",
  dueDate: new Date("2027-01-11T00:00:00Z"),
};
test("Both email fields expand all placeholders in one pass", () => {
  const template =
    "{clientName} | {invoiceNumber} | {firmName} | {invoiceAmount} | {dueDate}";
  const result = resolveInvoiceCopy({
    ...context,
    firm: {
      ...context.firm,
      invoiceEmailSubject: template,
      invoiceEmailMessage: template,
    },
  });
  const expected =
    "Sam Lee | INV-1001 | Miller & Co. | $1,500.50 | Jan 11, 2027";
  assert.deepEqual(result, { subject: expected, message: expected });
});
test("Names cannot add headers or expand as templates and absent dates are explicit", () => {
  const result = resolveInvoiceCopy({
    ...context,
    client: { name: "Casey\r\n{firmName} $&" },
    dueDate: null,
    firm: {
      ...context.firm,
      invoiceEmailSubject: "For {clientName}",
      invoiceEmailMessage: "{dueDate} / {dueDate} / {unknown}",
    },
  });
  assert.equal(result.subject, "For Casey {firmName} $&");
  assert.equal(result.message, "Not set / Not set / {unknown}");
  assert.ok(invoiceCopy.safeParse(result).success);
});
test("Existing firms keep their original invoice defaults", () => {
  assert.deepEqual(resolveInvoiceCopy(context), {
    subject: "Invoice INV-1001",
    message: "",
  });
});
