import {
  resolveInvoiceCopy,
  type FirmEmailDefaults,
  type InvoiceCopy,
} from "./invoice-copy";
import type { BillingRecord, BillingLineItem } from "@prisma/client";
import { formatCurrency, formatDate } from "./utils";

function escape(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Explicit allowlist. Never include internal notes, case details or portal links.
export function invoiceMessage(
  inv: Pick<
    BillingRecord,
    "invoiceNumber" | "issueDate" | "dueDate" | "totalAmount" | "paidAmount"
  > & {
    lineItems: Pick<
      BillingLineItem,
      "description" | "quantity" | "rate" | "amount"
    >[];
    firm: FirmEmailDefaults & {
      name: string;
      address?: string | null;
      email?: string | null;
      phone?: string | null;
      website?: string | null;
      invoiceLogo?: string | null;
      paymentInstructions?: string | null;
    };
    client: { name: string };
  },
  copy?: InvoiceCopy,
) {
  const email = copy ?? resolveInvoiceCopy(inv.firm, inv.invoiceNumber);
  const subject = "Invoice " + inv.invoiceNumber.replace(/[\r\n]/g, " ");
  const money = (value: BillingRecord["totalAmount"]) =>
    formatCurrency(value.toString());
  const issued = formatDate(inv.issueDate.toISOString());
  const due = inv.dueDate ? formatDate(inv.dueDate.toISOString()) : "Not set";
  const lines = inv.lineItems.map((l) => [
    l.description,
    l.quantity.toString(),
    money(l.rate),
    money(l.amount),
  ]);
  const summary = [
    ["Total", money(inv.totalAmount)],
    ["Paid", money(inv.paidAmount)],
    ["Balance due", money(inv.totalAmount.minus(inv.paidAmount))],
  ];
  const intro = [
    inv.firm.name,
    subject,
    "Bill to " + inv.client.name,
    "Issued " + issued,
    "Due " + due,
  ];
  const headings = ["Description", "Qty", "Rate", "Amount"];
  const contact = [
    inv.firm.address,
    inv.firm.phone,
    inv.firm.email,
    inv.firm.website,
  ]
    .map((value) => value?.trim() || "")
    .filter(Boolean);
  const logo = inv.firm.invoiceLogo || null;
  const payment = inv.totalAmount.gt(inv.paidAmount)
    ? inv.firm.paymentInstructions?.trim() ||
      "Please contact the firm to arrange payment and reference " +
        subject +
        "."
    : "";
  const text = [
    intro[0],
    ...contact,
    "",
    ...(email.message ? [email.message, ""] : []),
    ...intro.slice(1),
    "",
    ...[headings, ...lines, ...summary].map((r) => r.join(" | ")),
    ...(payment ? ["", "Payment instructions", payment] : []),
  ].join("\n");
  const html = `<div style="font:15px Arial,sans-serif;color:#102640;max-width:660px;margin:auto">
    <div style="border-top:4px solid #102640;border-bottom:2px solid #d1a753;background:white;padding:18px 10px">
      ${logo ? '<img src="cid:invoice-logo@linoscore.com" alt="Firm logo" style="display:block;max-width:190px;max-height:80px;margin-bottom:12px">' : ""}
      <strong style="font-size:21px">${escape(inv.firm.name)}</strong>
      <div style="font-size:13px;color:#495f74;line-height:1.6;overflow-wrap:anywhere">${contact.map(escape).join("<br>")}</div>
    </div>
    ${email.message ? '<p style="line-height:1.6;overflow-wrap:anywhere">' + escape(email.message).replace(/\n/g, "<br>") + "</p>" : ""}
    <h2>${escape(subject)}</h2><p>${intro.slice(2).map(escape).join("<br>")}</p>
    <table width="100%" cellpadding="6" style="border-collapse:collapse;font-size:14px">
    <thead><tr style="background:#edf3fa">${headings.map((h, i) => `<th align="${i ? "right" : "left"}">${h}</th>`).join("")}</tr></thead>
    <tbody>${lines.map((r) => `<tr>${r.map((v, i) => `<td style="border-bottom:1px solid #dce4ee;${i ? "white-space:nowrap;text-align:right" : "overflow-wrap:anywhere"}">${escape(v)}</td>`).join("")}</tr>`).join("")}
    ${summary.map(([label, value]) => `<tr><th colspan="3" align="right">${label}</th><td style="white-space:nowrap;text-align:right">${value}</td></tr>`).join("")}</tbody></table>
    ${payment ? `<div style="padding:16px;margin-top:20px;background:#edf3fa;border-left:3px solid #c79842;line-height:1.5;overflow-wrap:anywhere"><strong>Payment instructions</strong><br>${escape(payment).replace(/\r?\n/g, "<br>")}</div>` : ""}
    </div>`;
  const inlineLogo = logo
    ? [
        {
          filename: "firm-logo.png",
          contentType: "image/png",
          cid: "invoice-logo@linoscore.com",
          content: Buffer.from(logo.split(",")[1], "base64"),
        },
      ]
    : [];
  return {
    subject: email.subject,
    html,
    text,
    inlineLogo,
    pdf: { intro, headings, lines, summary, logo, contact, payment },
  };
}
