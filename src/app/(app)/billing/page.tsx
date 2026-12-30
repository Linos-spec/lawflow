"use client";
import { workspaceDay } from "@/lib/workspace-date";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Plus, DollarSign, Loader2 } from "lucide-react";
import { useRecordList } from "@/components/layout/record-list";
import { formatCurrency, formatDate } from "@/lib/utils";
import { PAYMENT_STATUS_LABELS } from "@/lib/constants";

interface BillingRecord {
  id: string;
  invoiceNumber: string;
  billingType: string;
  totalAmount: number;
  paidAmount: number;
  paymentStatus: string;
  dueDate: string;
  client: { id: string; name: string };
  case: { id: string; title: string; caseNumber: string };
  lineItems: unknown[];
}

const paymentStatusBadgeStyles: Record<string, { bg: string; text: string }> = {
  UNPAID: { bg: "var(--danger-bg)", text: "var(--danger)" },
  PARTIAL: { bg: "var(--warning-bg)", text: "var(--warning)" },
  PAID: { bg: "var(--success-bg)", text: "var(--success)" },
  OUTSTANDING: { bg: "var(--warning-bg)", text: "var(--warning)" },
  OVERDUE: { bg: "var(--danger-bg)", text: "var(--danger)" },
  VOID: { bg: "#F3F4F6", text: "var(--text-secondary)" },
};

export default function BillingPage() {
  const router = useRouter();
  const {
    rows: filtered,
    loading,
    query,
    filter,
    tools,
    error,
  } = useRecordList<BillingRecord>("billing");
  const search = query || filter;
  const [summary, setSummary] = useState<{
    outstanding: string;
    paid: string;
    overdue: string;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/v1/billing?summary=1&day=" + workspaceDay(), {
      signal: controller.signal,
    })
      .then((r) => r.json())
      .then((j) => {
        if (j.success) setSummary(j.data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="lf-page-header -mx-6 -mt-6 mb-6 px-6">
        <div className="flex items-end justify-between">
          <div>
            <h1
              className="text-2xl font-bold"
              style={{
                fontFamily: "var(--font-heading)",
                color: "var(--navy)",
              }}
            >
              Billing
            </h1>
            <p
              className="mt-0.5 text-sm"
              style={{ color: "var(--text-secondary)" }}
            >
              Manage invoices and billing records
            </p>
          </div>
          <Link href="/billing/new" className="lf-btn lf-btn-primary">
            <Plus style={{ width: 16, height: 16 }} />
            New Invoice
          </Link>
        </div>
      </div>

      {/* Loading state */}
      {loading ? (
        <div className="lf-card">
          <div className="lf-empty">
            <Loader2
              className="lf-empty-icon animate-spin"
              style={{ width: 36, height: 36, color: "var(--navy)" }}
            />
            <p className="lf-empty-title">Loading billing records...</p>
          </div>
        </div>
      ) : (
        <>
          {/* Summary cards */}
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="lf-card lf-stat-gold">
              <p
                className="text-sm font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Total Outstanding
              </p>
              <p
                className="text-2xl font-bold mt-1"
                style={{
                  fontFamily: "var(--font-heading)",
                  color: "var(--navy)",
                }}
              >
                {summary ? formatCurrency(summary.outstanding) : "—"}
              </p>
            </div>
            <div className="lf-card lf-stat-green">
              <p
                className="text-sm font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Total Paid
              </p>
              <p
                className="text-2xl font-bold mt-1"
                style={{
                  fontFamily: "var(--font-heading)",
                  color: "var(--success)",
                }}
              >
                {summary ? formatCurrency(summary.paid) : "—"}
              </p>
            </div>
            <div className="lf-card lf-stat-red">
              <p
                className="text-sm font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Overdue
              </p>
              <p
                className="text-2xl font-bold mt-1"
                style={{
                  fontFamily: "var(--font-heading)",
                  color: "var(--danger)",
                }}
              >
                {summary ? formatCurrency(summary.overdue) : "—"}
              </p>
            </div>
          </div>

          {tools(
            "Payment status",
            "Search by invoice, client or case",
            PAYMENT_STATUS_LABELS,
          )}
          {/* Table or empty state */}
          {error ??
            (filtered.length === 0 ? (
              <div className="lf-card">
                <div className="lf-empty">
                  <DollarSign className="lf-empty-icon" />
                  <p className="lf-empty-title">No invoices found</p>
                  <p className="lf-empty-desc">
                    {search
                      ? "Try adjusting your search."
                      : "Create your first invoice to start billing."}
                  </p>
                  {!search && (
                    <Link href="/billing/new" className="lf-btn lf-btn-gold">
                      <Plus style={{ width: 16, height: 16 }} />
                      Create First Invoice
                    </Link>
                  )}
                </div>
              </div>
            ) : (
              <div
                className="lf-card"
                style={{ padding: 0, overflowX: "auto" }}
              >
                <table className="lf-table record-table">
                  <thead>
                    <tr>
                      <th>Invoice #</th>
                      <th>Client</th>
                      <th>Case</th>
                      <th style={{ textAlign: "right" }}>Amount</th>
                      <th style={{ textAlign: "right" }}>Balance</th>
                      <th>Status</th>
                      <th>Due Date</th>
                      <th style={{ width: 48 }} />
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((r) => {
                      const ps =
                        paymentStatusBadgeStyles[r.paymentStatus] ||
                        paymentStatusBadgeStyles.UNPAID;
                      return (
                        <tr
                          key={r.id}
                          onClick={() => router.push(`/billing/${r.id}`)}
                          style={{ cursor: "pointer" }}
                        >
                          <td data-label="Invoice">
                            <span
                              className="text-sm font-semibold"
                              style={{ color: "var(--navy)" }}
                            >
                              <Link
                                href={`/billing/${r.id}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                {r.invoiceNumber}
                              </Link>
                            </span>
                          </td>
                          <td data-label="Client">
                            <span
                              className="text-sm"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {r.client.name}
                            </span>
                          </td>
                          <td data-label="Case">
                            <div>
                              <p
                                className="text-sm"
                                style={{ color: "var(--text-primary)" }}
                              >
                                {r.case.title}
                              </p>
                              <p
                                className="text-xs"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {r.case.caseNumber}
                              </p>
                            </div>
                          </td>
                          <td data-label="Amount" style={{ textAlign: "right" }}>
                            <span
                              className="text-sm font-semibold"
                              style={{ color: "var(--navy)" }}
                            >
                              {formatCurrency(r.totalAmount)}
                            </span>
                          </td>
                          <td data-label="Balance" className="text-right">
                            {r.paymentStatus === "VOID"
                              ? "—"
                              : formatCurrency(r.totalAmount - r.paidAmount)}
                          </td>
                          <td data-label="Status">
                            <span
                              className="lf-badge"
                              style={{ background: ps.bg, color: ps.text }}
                            >
                              {PAYMENT_STATUS_LABELS[r.paymentStatus] ||
                                r.paymentStatus}
                            </span>
                          </td>
                          <td data-label="Due date">
                            <span
                              className="text-sm"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              {r.dueDate ? formatDate(r.dueDate) : "—"}
                            </span>
                          </td>
                          <td data-label="">
                            <Link
                              onClick={(e) => e.stopPropagation()}
                              href={`/billing/${r.id}`}
                            >
                              View
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ))}
        </>
      )}
    </div>
  );
}
