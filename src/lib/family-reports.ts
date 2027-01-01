import type { Plan } from "./family-plan";
export type Entry = NonNullable<Plan["records"]>[number];
export const financial = [
  "Income",
  "Expense",
  "Asset",
  "Liability",
  "Support due",
  "Support paid",
];
export const schedules = ["Parenting exchange", "Holiday", "Vacation"];
export const money = (v: number) => (v / 100).toFixed(2);
const cents = (r: Entry) => Math.round(Number(r.amount || 0) * 100);
export function ledger(rows: Entry[], from: string, asOf: string) {
  const sorted = rows
    .filter((r) => financial.includes(r.kind) && r.date)
    .sort((a, b) => a.date.localeCompare(b.date));
  const total = (kind: string, start = "", end = asOf) =>
    sorted.reduce(
      (s, r) =>
        s +
        (r.kind === kind && r.date >= start && r.date <= end ? cents(r) : 0),
      0,
    );
  const balance = total("Support due") - total("Support paid");
  const future = total("Support due", "", "9999-12-31") - total("Support due");
  const pending = sorted
    .filter((r) => r.kind === "Support due" && r.date <= asOf)
    .map((r) => ({ r, left: cents(r) }));
  const allocations: string[] = [];
  let cursor = 0;
  for (const payment of sorted.filter(
    (r) => r.kind === "Support paid" && r.date <= asOf,
  )) {
    let available = cents(payment);
    while (available > 0 && cursor < pending.length) {
      const debt = pending[cursor];
      const applied = Math.min(debt.left, available);
      if (applied)
        allocations.push(
          payment.date +
            " " +
            payment.title +
            " → " +
            debt.r.date +
            " " +
            debt.r.title +
            " · " +
            money(applied),
        );
      debt.left -= applied;
      available -= applied;
      if (!debt.left) cursor++;
    }
    if (available)
      allocations.push(
        payment.date + " " + payment.title + " · Credit " + money(available),
      );
  }
  const overdue = pending.reduce(
    (n, d) => n + (d.r.date < asOf ? d.left : 0),
    0,
  );
  const months = [
    ...new Set(
      sorted
        .filter((r) => r.date >= from && r.date <= asOf)
        .map((r) => r.date.slice(0, 7)),
    ),
  ];
  const monthly = months.map((m) =>
    [
      m,
      ...financial.map((k) =>
        money(
          total(k, from > m ? from : m, asOf < m + "-31" ? asOf : m + "-31"),
        ),
      ),
    ].join(" · "),
  );
  const lines = [
    "Period " + (from || "inception") + " through " + asOf,
    ...financial.map((k) => k + " · " + money(total(k, from))),
    "Support balance as of " + asOf + " · " + money(balance),
    "Overdue · " + money(overdue),
    "Future obligations · " + money(future),
    "Monthly activity",
    ["Month", ...financial].join(" · "),
    ...monthly,
    "Payment allocation through " + asOf + " · oldest first",
    ...allocations,
  ];
  return {
    sharedLines: lines.slice(0, lines.length - allocations.length - 1),
    balance,
    overdue,
    future,
    lines,
    monthly,
    allocations,
    total,
    sorted,
  };
}
function occurs(r: Entry, day: string) {
  if (
    !r.date ||
    r.date > day ||
    (r.until && r.repeat !== "Once" && day > r.until) ||
    r.skip?.includes(day)
  )
    return false;
  if (r.repeat === "Once")
    return r.kind === "Vacation" && r.until ? day <= r.until : day === r.date;
  const d = new Date(day);
  if (r.repeat === "Weekly" || r.repeat === "Every two weeks")
    return (
      ((+d - Date.parse(r.date)) / 86400000) %
        (r.repeat === "Weekly" ? 7 : 14) ===
      0
    );
  const end = new Date(d);
  end.setUTCMonth(d.getUTCMonth() + 1, 0);
  return (
    (r.repeat !== "Yearly" || day.slice(5, 7) === r.date.slice(5, 7)) &&
    d.getUTCDate() === Math.min(end.getUTCDate(), Number(r.date.slice(-2)))
  );
}
export function parenting(rows: Entry[], month: string, priority: boolean) {
  const date = new Date(month + "-01T00:00:00Z");
  const list = rows.filter((r) => schedules.includes(r.kind));
  const days = [];
  const shares = new Map<string, number>();
  while (Number.isFinite(+date) && date.toISOString().startsWith(month + "-")) {
    const day = date.toISOString().slice(0, 10);
    const matches = list.filter((r) => occurs(r, day));
    const special = matches.filter((r) => r.kind !== "Parenting exchange");
    const active = priority && special.length ? special : matches;
    const assigned = active.length === 1 ? active[0].parent?.trim() : "";
    if (assigned) shares.set(assigned, (shares.get(assigned) || 0) + 1);
    const label = active
      .map((r) => [r.title, r.parent, r.details].filter(Boolean).join(" · "))
      .join(" / ");
    days.push({
      day,
      label,
      active,
      overlap: matches.length > 1,
      warning:
        active.length > 1
          ? "Resolve overlap"
          : matches.length > 1
            ? "Special date takes precedence"
            : "",
    });
    date.setUTCDate(date.getUTCDate() + 1);
  }
  const count = [...shares.values()].reduce((n, v) => n + v, 0);
  const summary = [
    ...[...shares].map(
      ([k, v]) =>
        k + " · " + v + " nights (" + ((100 * v) / count).toFixed(1) + "%)",
    ),
    "Unassigned or conflicting nights · " + (days.length - count),
  ];
  return {
    days,
    summary,
    lines: [
      "Parenting schedule · " + month,
      ...summary,
      ...days
        .filter((d) => d.label)
        .map((d) => [d.day, d.label, d.warning].filter(Boolean).join(" · ")),
    ],
  };
}

export function childSchedules(
  rows: Entry[],
  month: string,
  priority: boolean,
  people: Plan["parties"],
  privateCopy = false,
) {
  const children = people.filter((p) => p.role === "Child");
  const groups = children.length ? children : [null];
  const reports = groups.map((child, i) => {
    const label = child
      ? privateCopy
        ? child.name
        : "Child " + (i + 1)
      : "All children";
    const filtered = rows.filter(
      (r) => !r.childId || r.childId === child?.childId,
    );
    const result = parenting(
      privateCopy
        ? filtered
        : filtered.map((r) => ({ ...r, title: r.kind, details: "" })),
      month,
      priority,
    );
    return { ...result, label };
  });
  return { reports, lines: reports.flatMap((r) => [r.label, ...r.lines]) };
}
