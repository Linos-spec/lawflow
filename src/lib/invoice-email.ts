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
  inv: BillingRecord & {
    lineItems: BillingLineItem[];
    firm: { name: string };
    client: { name: string };
  },
) {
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
  const text = [
    ...intro,
    "",
    ...[headings, ...lines, ...summary].map((r) => r.join(" | ")),
  ].join("\n");
  const html = `<div style="font:15px Arial,sans-serif;color:#102640;max-width:660px;margin:auto">
    <div style="background:#102640;color:white;padding:18px;border-bottom:3px solid #d1a753">${escape(inv.firm.name)}</div>
    <h2>${escape(subject)}</h2><p>${intro.slice(2).map(escape).join("<br>")}</p>
    <table width="100%" cellpadding="6" style="border-collapse:collapse;font-size:14px">
    <thead><tr style="background:#edf3fa">${headings.map((h) => `<th align="left">${h}</th>`).join("")}</tr></thead>
    <tbody>${lines.map((r) => `<tr>${r.map((v) => `<td style="border-bottom:1px solid #dce4ee;overflow-wrap:anywhere">${escape(v)}</td>`).join("")}</tr>`).join("")}
    ${summary.map(([label, value]) => `<tr><th colspan="3" align="right">${label}</th><td>${value}</td></tr>`).join("")}</tbody></table></div>`;
  return { subject, html, text, pdf: { intro, headings, lines, summary } };
}
