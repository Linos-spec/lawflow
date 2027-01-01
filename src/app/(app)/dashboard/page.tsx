"use client";
import { workspaceDay } from "@/lib/workspace-date";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import {
  Briefcase,
  CalendarClock,
  AlertTriangle,
  DollarSign,
  Plus,
  UserPlus,
  Clock,
  FileText,
  FileSignature,
  FolderOpen,
  ArrowRight,
  ChevronRight,
  Folder,
  Loader2,
} from "lucide-react";

import { formatCurrency } from "@/lib/utils";

interface ActivityRecord {
  id: string;
  action: string;
  entity: string;
  entityLabel: string | null;
  details: string | null;
  actorName: string | null;
  createdAt: string;
}

function activityVerb(action: string): string {
  // "case.create" → "created", "deadline.delete" → "deleted", fallback: humanize
  const v = action.split(".")[1] || action;
  const map: Record<string, string> = {
    create: "created",
    update: "updated",
    delete: "deleted",
    remove: "removed",
    convert: "converted",
    login: "signed in",
    login_failed: "failed sign-in",
    role_change: "changed role",
    profile_update: "updated profile",
    password_reset: "reset password",
  };
  return map[v] || v.replace(/_/g, " ");
}

function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

interface CaseRecord {
  id: string;
  status: string;
  title: string;
  caseNumber: string;
  client: { name: string };
}

interface DeadlineRecord {
  id: string;
  title: string;
  dueDate: string;
  status: string;
  priority: string;
  case: { id: string; title: string; caseNumber: string };
}

const quickActions = [
  { label: "Add Client", icon: UserPlus, href: "/clients/new" },
  { label: "Upload Document", icon: FolderOpen, href: "/documents" },
  { label: "Set Deadline", icon: Clock, href: "/deadlines/new" },
  { label: "New Invoice", icon: FileText, href: "/billing/new" },
];

function formatStatusLabel(status: string): string {
  if (status === "OPEN") return "Intake";
  return status
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function DashboardPage() {
  const { data: session } = useSession();
  const firstName = session?.user?.name?.split(" ")[0] || "Counselor";

  // Hydration-safe greeting and date
  const [greeting, setGreeting] = useState("Welcome");
  const [dateStr, setDateStr] = useState("");

  // Hydration-safe: set greeting and date only on client
  useEffect(() => {
    const hour = new Date().getHours();
    if (hour < 12) setGreeting("Good morning");
    else if (hour < 17) setGreeting("Good afternoon");
    else setGreeting("Good evening");

    setDateStr(
      new Date().toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
    );
  }, []);

  const [overview, setOverview] = useState<Overview>();
  const [activity, setActivity] = useState<ActivityRecord[]>([]);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState("All");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    fetch("/api/v1/overview?day="+workspaceDay(), { signal })
      .then((r) => r.json())
      .then((j) => {
        if (!j.success) throw Error();
        setOverview(j.data);
      })
      .catch(() => {
        if (!signal.aborted) setFailed(true);
      });
    fetch("/api/v1/audit-logs?limit=5", { signal })
      .then((r) => r.json())
      .then((j) => {
        if (j.success) setActivity(j.data.logs);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [attempt]);

  if (failed)
    return (
      <div className="lf-card" role="alert">
        Unable to load the practice overview.{" "}
        <button
          className="lf-btn lf-btn-outline"
          onClick={() => {
            setFailed(false);
            setAttempt(attempt + 1);
          }}
        >
          Retry
        </button>
      </div>
    );
  if (!overview)
    return (
      <div role="status" className="flex justify-center gap-2 py-20">
        <Loader2 className="animate-spin" /> Loading dashboard…
      </div>
    );
  const {
    statuses,
    pending,
    overdue,
    unpaid,
    outstanding,
    signatures,
    overdueInvoices,
    recent,
  } = overview;
  const total = statuses.reduce((n, s) => n + s._count, 0);
  const active = statuses.reduce(
    (n, s) => n + (s.status === "ACTIVE" ? s._count : 0),
    0,
  );
  const metrics = [
    {
      label: "Active cases",
      value: active,
      sub: total + (total === 1 ? " total case" : " total cases"),
      icon: Briefcase,
      href: "/cases",
      color: "blue",
    },
    {
      label: "Pending deadlines",
      value: pending,
      sub: "View deadlines",
      icon: CalendarClock,
      href: "/deadlines",
      color: "amber",
    },
    {
      label: "Overdue deadlines",
      value: overdue,
      sub: overdue ? "Needs attention" : "None overdue",
      icon: AlertTriangle,
      href: "/deadlines",
      color: "rose",
    },
    {
      label: "Outstanding balance",
      value: formatCurrency(outstanding),
      sub: unpaid + (unpaid === 1 ? " open invoice" : " open invoices"),
      icon: DollarSign,
      href: "/billing",
      color: "teal",
    },
  ];
  let angle = 0;
  const stops = statuses.map((s) => {
    const start = angle;
    angle += (360 * s._count) / total;
    return colors[s.status] + " " + start + "deg " + angle + "deg";
  });
  const schedule = overview.deadlines
    .filter((d) => filter === "All" || d.status === filter)
    .slice(0, 5);
  return (
    <div className="overview">
      <header className="welcome">
        <div>
          <h1>
            {greeting}, {firstName}
          </h1>
          <p>{dateStr}</p>
        </div>
        <Link className="lf-btn lf-btn-primary" href="/cases/new">
          <Plus size={17} />
          New case
        </Link>
      </header>
      {!!overview.pendingChanges?.length&&<section className="lf-card p-4 mb-4"><h2 className="font-semibold">Party changes awaiting conflict review</h2>{overview.pendingChanges.map(item=><Link className="block underline" key={item.id} href={"/cases/"+item.caseId}>{item.matter.caseNumber} · Review proposed parties</Link>)}</section>}
      {!!overview.hearingReviews?.length&&<section className="lf-card p-4 mb-4"><h2 className="font-semibold">Dates awaiting review</h2>{overview.hearingReviews.map(item=><Link className="block underline" key={item.id} href={"/cases/"+item.id}>{item.title} · {item.count} pending{item.mine?" · Assigned to you":""}</Link>)}</section>}
      {!overview.recent.length&&<p className="lf-card p-4 mb-4">First family case? <Link className="underline" href="/register/demo">Try the guided demo</Link> or <Link className="underline" href="/leads?new=1">start with intake and a conflict check</Link>.</p>}
      <div className="metrics">
        {metrics.map((m) => (
          <Link
            key={m.label}
            href={m.href}
            className={"panel metric " + m.color}
          >
            <div>
              <span>{m.label}</span>
              <i>
                <m.icon size={19} />
              </i>
            </div>
            <strong>{m.value}</strong>
            <small>
              {m.sub}
              <ChevronRight size={13} />
            </small>
          </Link>
        ))}
      </div>
      <div className="overview-grid">
        <section className="panel">
          <Heading title="Deadline queue" href="/deadlines" />
          <div className="queue-tabs">
            {["All", "OVERDUE", "PENDING"].map((f) => (
              <button
                key={f}
                aria-pressed={f === filter}
                onClick={() => setFilter(f)}
              >
                {formatStatusLabel(f)}
              </button>
            ))}
          </div>
          {schedule.map((d) => {
            const day = new Date(d.dueDate);
            const zone = /T00:00:00([.]000)?Z$/.test(d.dueDate)
              ? "UTC"
              : undefined;
            return (
              <Link
                key={d.id}
                className="overview-row"
                href={d.case?.id ? "/cases/" + d.case.id : "/deadlines"}
              >
                <time
                  dateTime={d.dueDate}
                  className={d.status === "OVERDUE" ? "late" : ""}
                >
                  {day.toLocaleDateString("en-US", {
                    month: "short",
                    timeZone: zone,
                  })}
                  <b>
                    {day.toLocaleDateString("en-US", {
                      day: "numeric",
                      timeZone: zone,
                    })}
                  </b>
                </time>
                <div className="grow min-w-0">
                  <p className="truncate">{d.title}</p>
                  <small className="block truncate">
                    {d.case?.title || "Firm deadline"}
                  </small>
                </div>
                <span
                  className={
                    "tag " + (d.status === "OVERDUE" ? "late" : d.priority)
                  }
                >
                  {d.status === "OVERDUE"
                    ? "Overdue"
                    : formatStatusLabel(d.priority) + " priority"}
                </span>
                <ChevronRight size={16} />
              </Link>
            );
          })}
          {!schedule.length && (
            <div className="blank">
              <CalendarClock />
              No {filter === "All" ? "open" : filter.toLowerCase()} deadlines
              <Link href="/deadlines/new">Set a deadline</Link>
            </div>
          )}
        </section>
        <section className="panel">
          <Heading title="Case overview" href="/cases" />
          <div
            className="case-ring"
            style={{
              background: total
                ? "conic-gradient(" + stops.join(",") + ")"
                : "#e6edf5",
            }}
          >
            <div>
              <strong>{total}</strong>
              <small>Total cases</small>
            </div>
          </div>
          <div className="legend">
            {statuses.map((s) => (
              <div key={s.status}>
                <i style={{ background: colors[s.status] }} />
                {formatStatusLabel(s.status)}
                <b>{s._count}</b>
              </div>
            ))}
            {!total && <Link href="/cases/new">Create your first case</Link>}
          </div>
        </section>
        <section className="panel">
          <Heading title="Recent cases" href="/cases" />
          {recent.map((c) => (
            <Link key={c.id} className="overview-row" href={"/cases/" + c.id}>
              <Folder size={18} />
              <div className="grow min-w-0">
                <p className="truncate">{c.title}</p>
                <small className="block truncate">
                  {c.caseNumber} · {c.client.name}
                </small>
              </div>
              <span className={"tag " + c.status}>
                {formatStatusLabel(c.status)}
              </span>
              <ChevronRight size={16} />
            </Link>
          ))}
          {!recent.length && (
            <div className="blank">
              Recently updated cases will appear here.
            </div>
          )}
        </section>
        <section className="panel">
          <Heading title="Quick actions" />
          {quickActions.map((a) => (
            <Link className="shortcut" key={a.href} href={a.href}>
              <a.icon size={17} />
              {a.label}
              <ChevronRight size={15} />
            </Link>
          ))}
          {signatures > 0 && (
            <Link href="/documents" className="shortcut">
              <FileSignature size={17} />
              {signatures} awaiting signature
            </Link>
          )}
          {overdueInvoices > 0 && (
            <Link href="/billing" className="shortcut">
              <AlertTriangle size={17} />
              {overdueInvoices} overdue invoices
            </Link>
          )}
        </section>
      </div>
      {!!activity.length && (
        <section className="panel">
          <Heading title="Recent activity" href="/settings?tab=audit" />
          {activity.map((a) => (
            <div className="overview-row" key={a.id}>
              <div className="grow min-w-0">
                <b>{a.actorName || "Someone"}</b> {activityVerb(a.action)}{" "}
                {a.entityLabel || a.entity.toLowerCase()}{" "}
                {a.details && <small> · {a.details}</small>}
              </div>
              <small className="shrink-0">{timeAgo(a.createdAt)}</small>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

function Heading({ title, href }: { title: string; href?: string }) {
  return (
    <div className="panel-heading">
      <h2>{title}</h2>
      {href && (
        <Link href={href}>
          View all <ArrowRight size={14} />
        </Link>
      )}
    </div>
  );
}

const colors: Record<string, string> = {
  OPEN: "#55a8ef",
  ACTIVE: "#155db8",
  PENDING: "#d2a24a",
  ON_HOLD: "#786abf",
  CLOSED: "#29958a",
  ARCHIVED: "#92a0b4",
};
interface Overview {
  pendingChanges?:{id:string;caseId:string;matter:{caseNumber:string}}[];
  hearingReviews?:{id:string;title:string;count:number;mine:boolean}[];
  statuses: { status: string; _count: number }[];
  deadlines: DeadlineRecord[];
  recent: CaseRecord[];
  pending: number;
  overdue: number;
  unpaid: number;
  outstanding: number;
  overdueInvoices: number;
  signatures: number;
}
