"use client";
import { workspaceDay } from "@/lib/workspace-date";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Plus,
  CalendarClock,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { useRecordList } from "@/components/layout/record-list";
import { formatDate } from "@/lib/utils";
import { PRIORITY_LABELS } from "@/lib/constants";
import { DeadlineCalculator } from "@/components/deadlines/deadline-calculator";
import { CalendarSubscribe } from "@/components/deadlines/calendar-subscribe";

interface DeadlineRecord {
  id: string;
  title: string;
  eventTime?:string;eventZone?:string;eventLocation?:string;eventJudge?:string;eventSource?:string;dueDate: string;
  deadlineType: string;
  status: string;
  priority: string;
  case: { id: string; title: string; caseNumber: string };
}

const priorityStyles: Record<string, { bg: string; text: string }> = {
  URGENT: { bg: "var(--danger-bg)", text: "var(--danger)" },
  HIGH: { bg: "var(--danger-bg)", text: "var(--danger)" },
  MEDIUM: { bg: "var(--warning-bg)", text: "var(--warning)" },
  LOW: { bg: "var(--success-bg)", text: "var(--success)" },
};

export default function DeadlinesPage() {
  const { rows, loading, tools, error } =
    useRecordList<DeadlineRecord>("deadlines");
  const [counts, setCounts] = useState<Record<string, number>>();
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/v1/deadlines?summary=1&day=" + workspaceDay(), {
      signal: controller.signal,
    })
      .then((r) => r.json())
      .then((j) => {
        if (j.success) setCounts(j.data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  const states: Record<string, string> = {
    PENDING: "Pending",
    OVERDUE: "Overdue",
    COMPLETED: "Completed",
    CANCELLED: "Cancelled",
  };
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
              Deadlines
            </h1>
            <p
              className="mt-0.5 text-sm"
              style={{ color: "var(--text-secondary)" }}
            >
              Track important dates and filing deadlines
            </p>
          </div>
          <Link href="/deadlines/new" className="lf-btn lf-btn-primary">
            <Plus style={{ width: 16, height: 16 }} />
            New Deadline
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
            <p className="lf-empty-title">Loading deadlines...</p>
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
                Pending
              </p>
              <p
                className="text-2xl font-bold mt-1"
                style={{
                  fontFamily: "var(--font-heading)",
                  color: "var(--navy)",
                }}
              >
                {counts ? (counts.PENDING ?? 0) : "—"}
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
                {counts ? (counts.OVERDUE ?? 0) : "—"}
              </p>
            </div>
            <div className="lf-card lf-stat-green">
              <p
                className="text-sm font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Completed
              </p>
              <p
                className="text-2xl font-bold mt-1"
                style={{
                  fontFamily: "var(--font-heading)",
                  color: "var(--success)",
                }}
              >
                {counts ? (counts.COMPLETED ?? 0) : "—"}
              </p>
            </div>
          </div>

          {tools("Deadline status", "Search deadlines or cases", states)}
          {error ??
            (rows.length === 0 ? (
              <div className="lf-card lf-empty">
                <CalendarClock className="lf-empty-icon" />
                <h2>No matching deadlines</h2>
                <Link href="/deadlines/new" className="lf-btn lf-btn-primary">
                  Set deadline
                </Link>
              </div>
            ) : (
              <section
                className="lf-card agenda"
                aria-label="Scheduled deadlines"
              >
                {rows.map((d) => {
                  const closed =
                    d.status === "CANCELLED" || d.status === "COMPLETED";
                  const late =
                    d.status === "OVERDUE" ||
                    (!closed && d.dueDate.slice(0, 10) < workspaceDay());
                  const Icon = closed
                    ? CheckCircle2
                    : late
                      ? AlertTriangle
                      : Clock;
                  const style =
                    priorityStyles[d.priority] || priorityStyles.MEDIUM;
                  return (
                    <Link
                      href={`/cases/${d.case.id}#deadlines`}
                      key={d.id}
                      className="overview-row"
                    >
                      <Icon
                        size={18}
                        color={
                          closed
                            ? "var(--text-muted)"
                            : late
                              ? "var(--danger)"
                              : "var(--brand)"
                        }
                      />
                      <div className="min-w-0 grow">
                        <p>{d.title}</p><p className="text-xs break-words">{[d.eventLocation,d.eventJudge,d.eventSource].filter(Boolean).join(" · ")}</p>
                        <small>
                          {d.case.caseNumber} · {d.case.title}
                        </small>
                      </div>
                      <span
                        className="lf-badge"
                        style={{ background: style.bg, color: style.text }}
                      >
                        {PRIORITY_LABELS[d.priority] || d.priority}
                      </span>
                      <div className="agenda-date">
                        <b>{formatDate(d.dueDate)}</b>{d.eventTime&&<p>{d.eventTime} {d.eventZone}</p>}
                        <small
                          style={{
                            color: late ? "var(--danger)" : "var(--muted)",
                          }}
                        >
                          {late ? "Overdue" : states[d.status]}
                        </small>
                      </div>
                    </Link>
                  );
                })}
              </section>
            ))}
          <details className="deadline-tools">
            <summary>Deadline calculator and calendar subscription</summary>
            <div className="module-split mt-4">
              <DeadlineCalculator />
              <CalendarSubscribe />
            </div>
          </details>
        </>
      )}
    </div>
  );
}
