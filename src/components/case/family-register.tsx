import { useState } from "react";
import { ReviewedReport } from "./report-buttons";
import {
  financial,
  schedules,
  ledger,
  childSchedules,
  money,
  type Entry,
} from "@/lib/family-reports";
import { workspaceDay } from "@/lib/workspace-date";
import { categories, type Plan } from "@/lib/family-plan";
const templates = {
  "Parenting plan": [
    "Children and guardians",
    "Regular parenting time and exchanges",
    "Holidays and travel",
    "Decision making and communication",
    "Review dates",
  ],
  "Financial statement": [
    "Reporting period and currency",
    "Income and expenses",
    "Assets and liabilities",
    "Support history",
    "Supporting evidence",
  ],
  "Settlement proposal": [
    "Parties and related orders",
    "Parenting arrangements",
    "Property and debt",
    "Support terms",
    "Unresolved issues and next steps",
  ],
};
function draft(
  title: keyof typeof templates,
  plan: Plan,
  extra: string[],
  from: string,
  asOf: string,
  client: string,
  internal: boolean,
) {
  const lines = [
    title + " — confidential working draft",
    "For lawyer review. Verify all details before use.",
    plan.jurisdiction || "[Jurisdiction and court]",
    "",
    "Represented client · " + (client || "[Confirm client before sharing]"),
    ...plan.parties
      .filter((p) => internal || p.role === "Opposing party")
      .map(
        (p) =>
          p.role +
          " · " +
          p.name +
          (internal ? " · " + (p.relationship || "") : ""),
      ),
    ...templates[title].map(
      (h) => "\n" + h + "\n[Enter proposed terms or verified information]",
    ),
    internal ? "\nWorking notes" : "\nReviewed period and schedule",
  ];
  for (const r of internal ? plan.records || [] : []) {
    if (
      title === "Financial statement" &&
      (!financial.includes(r.kind) || r.date < from || r.date > asOf)
    )
      continue;
    if (
      title === "Parenting plan" &&
      !schedules.includes(r.kind) &&
      r.kind !== "Court order"
    )
      continue;
    lines.push(
      [r.date, r.kind, r.title, r.amount, r.repeat, r.until, r.details]
        .filter(Boolean)
        .join(" · "),
    );
  }
  return [
    ...lines,
    ...extra,
    plan.clauses?.[title] || "[Insert firm-approved local clauses]",
    "Signature ________________________   Date ____________",
    "Signature ________________________   Date ____________",
  ].join("\n");
}
export function FamilyRegister({
  plan,
  caseId,
  client,
  dirty,
  change,
}: {
  plan: Plan;
  caseId: string;
  client: string;
  dirty: boolean;
  change: (p: Plan) => void;
}) {
  const rows = plan.records ?? [];
  const set = (records: Entry[]) => change({ ...plan, records });
  const [from, start] = useState(""),
    [through, end] = useState(workspaceDay()),
    [month, showMonth] = useState(workspaceDay().slice(0, 7));
  const [template, selectTemplate] =
    useState<keyof typeof templates>("Parenting plan");
  const account = ledger(rows, from, through);
  const [focus, selectChild] = useState(0);
  const schedulesFor = (internal: boolean) =>
    childSchedules(rows, month, !!plan.holidayPriority, plan.parties, internal);
  const all = schedulesFor(true);
  const schedule = all.reports[focus] || all.reports[0];
  const report = (t: keyof typeof templates, internal: boolean) =>
    draft(
      t,
      plan,
      [
        ...(t !== "Parenting plan"
          ? internal
            ? account.lines
            : account.sharedLines
          : []),
        ...(t !== "Financial statement" ? schedulesFor(internal).lines : []),
      ],
      from,
      through,
      client,
      internal,
    );
  return (
    <section className="border-t pt-4 space-y-3">
      <h3 className="font-semibold">Family records</h3>
      <p>
        Use one currency. Period totals include entries in the selected range.
        Support balances include all entries through the end date, allocating
        payments to the oldest obligations first.
      </p>
      <div className="grid sm:grid-cols-2 gap-2">
        <label>
          Period from
          <input
            type="date"
            className="lf-input"
            max={through}
            value={from}
            onChange={(e) => start(e.target.value)}
          />
        </label>
        <label>
          As of
          <input
            type="date"
            className="lf-input"
            min={from}
            value={through}
            onChange={(e) => end(e.target.value || workspaceDay())}
          />
        </label>
      </div>
      <div className="grid sm:grid-cols-3 gap-2">
        {financial.map((kind) => (
          <div className="rounded bg-slate-50 p-2" key={kind}>
            {kind} · {money(account.total(kind, from))}
          </div>
        ))}
      </div>
      <p className="font-semibold">
        Support balance · {money(account.balance)}
      </p>
      <p>
        Overdue · {money(account.overdue)} · Future obligations ·{" "}
        {money(account.future)}
      </p>
      <details>
        <summary>Monthly statements and payment allocation</summary>
        {account.lines.map((line, i) => (
          <p className="break-words" key={i}>
            {line}
          </p>
        ))}
      </details>
      {rows.map((r, i) => {
        const patch = (v: Partial<Entry>) =>
          set(rows.map((e, j) => (j === i ? { ...e, ...v } : e)));
        return (
          <fieldset
            className="grid min-w-0 gap-2 sm:grid-cols-2 border rounded p-3"
            key={i}
          >
            <legend>Record {i + 1}</legend>
            <label>
              Record type
              <select
                className="lf-input"
                value={r.kind}
                onChange={(e) =>
                  patch({
                    kind: e.target.value as Entry["kind"],
                    childId: undefined,
                    repeat: "Once",
                    amount: "",
                    until: "",
                    done: false,
                  })
                }
              >
                {categories.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Record title
              <input
                className="lf-input"
                maxLength={300}
                value={r.title}
                onChange={(e) => patch({ title: e.target.value })}
              />
            </label>
            <label>
              {r.kind === "Court order" ? "Compliance date" : "Record date"}
              <input
                className="lf-input"
                type="date"
                value={r.date}
                onChange={(e) => patch({ date: e.target.value })}
              />
            </label>
            {financial.includes(r.kind) && (
              <label>
                Amount
                <input
                  className="lf-input"
                  inputMode="decimal"
                  value={r.amount}
                  onChange={(e) => {
                    if (/^\d{0,10}(\.\d{0,2})?$/.test(e.target.value))
                      patch({ amount: e.target.value });
                  }}
                />
              </label>
            )}
            {schedules.includes(r.kind) && (
              <>
                <label>
                  Applies to
                  <select
                    className="lf-input"
                    value={r.childId || ""}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (!value.startsWith("add"))
                        return patch({ childId: value || undefined });
                      const childId = crypto.randomUUID();
                      change({
                        ...plan,
                        parties: plan.parties.map((p, j) =>
                          value === "add" + j ? { ...p, childId } : p,
                        ),
                        records: rows.map((v, j) =>
                          j === i ? { ...v, childId } : v,
                        ),
                      });
                    }}
                  >
                    <option value="">All children</option>
                    {plan.parties.map(
                      (p, j) =>
                        p.role === "Child" && (
                          <option key={j} value={p.childId || "add" + j}>
                            {p.name}
                          </option>
                        ),
                    )}
                  </select>
                </label>
                <label>
                  Frequency
                  <select
                    className="lf-input"
                    value={r.repeat}
                    onChange={(e) =>
                      patch({ repeat: e.target.value as Entry["repeat"] })
                    }
                  >
                    {[
                      "Once",
                      "Weekly",
                      "Every two weeks",
                      "Monthly",
                      "Yearly",
                    ].map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Overnight parent
                  <input
                    className="lf-input"
                    value={r.parent || ""}
                    onChange={(e) => patch({ parent: e.target.value })}
                  />
                </label>
                <label>
                  Exclude a date
                  <input
                    type="date"
                    className="lf-input"
                    value=""
                    onChange={(e) => {
                      if (e.target.value)
                        patch({
                          skip: Array.from(
                            new Set([...(r.skip || []), e.target.value]),
                          ),
                        });
                    }}
                  />
                </label>
                {r.skip?.map((d) => (
                  <button
                    className="lf-btn lf-btn-outline"
                    key={d}
                    onClick={() =>
                      patch({ skip: r.skip?.filter((v) => v !== d) })
                    }
                  >
                    Restore {d}
                  </button>
                ))}
                {(r.repeat !== "Once" || r.kind === "Vacation") && (
                  <label>
                    Through
                    <input
                      className="lf-input"
                      type="date"
                      min={r.date}
                      value={r.until}
                      onChange={(e) => patch({ until: e.target.value })}
                    />
                  </label>
                )}
              </>
            )}
            {r.kind === "Court order" && (
              <label>
                <input
                  type="checkbox"
                  checked={r.done}
                  onChange={(e) => patch({ done: e.target.checked })}
                />{" "}
                Compliance verified
              </label>
            )}
            <label>
              {r.kind === "Court order"
                ? "Order reference, obligations and modifications"
                : schedules.includes(r.kind)
                  ? "People, exchange time, zone and place"
                  : "Details and reference"}
              <textarea
                className="lf-input"
                maxLength={1000}
                value={r.details}
                onChange={(e) => patch({ details: e.target.value })}
              />
            </label>
            <button
              className="lf-btn lf-btn-outline"
              onClick={() => set(rows.filter((_, j) => j !== i))}
            >
              Remove record
            </button>
          </fieldset>
        );
      })}
      <button
        className="lf-btn lf-btn-outline"
        onClick={() =>
          set([
            ...rows,
            {
              kind: "Case event",
              date: "",
              title: "",
              amount: "",
              repeat: "Once",
              until: "",
              done: false,
              details: "",
            },
          ])
        }
      >
        Add family record
      </button>
      <h3 className="font-semibold">Parenting calendar</h3>
      <label>
        Schedule month
        <input
          type="month"
          className="lf-input"
          value={month}
          onChange={(e) =>
            showMonth(e.target.value || workspaceDay().slice(0, 7))
          }
        />
      </label>
      <label className="block">
        <input
          type="checkbox"
          checked={!!plan.holidayPriority}
          onChange={(e) =>
            change({ ...plan, holidayPriority: e.target.checked })
          }
        />{" "}
        Holidays and vacations override regular exchanges
      </label>
      <p>
        Shares use explicitly assigned nights only. Enter one overnight parent
        per date. Exclude a date and add a one-time entry to replace it.
      </p>
      {all.reports.length > 1 && (
        <label>
          Calendar child
          <select
            className="lf-input"
            value={all.reports.indexOf(schedule)}
            onChange={(e) => selectChild(Number(e.target.value))}
          >
            {all.reports.map((r, i) => (
              <option value={i} key={i}>
                Child {i + 1} · {r.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {schedule.summary.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <div className="grid grid-cols-7 gap-1 text-xs">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
          <b key={day}>{day}</b>
        ))}
        {schedule.days.map((d, i) => (
          <div
            key={d.day}
            style={
              i === 0
                ? { gridColumnStart: new Date(d.day).getUTCDay() + 1 }
                : undefined
            }
            className={
              "min-w-0 break-words rounded p-1 " +
              (d.overlap
                ? "bg-amber-100"
                : d.label
                  ? "bg-teal-50"
                  : "bg-slate-50")
            }
          >
            {d.day.slice(-2)}
            <div>{d.active.map((v) => v.parent || v.title).join(" / ")}</div>
          </div>
        ))}
      </div>
      {schedule.days
        .filter((d) => d.label)
        .map((d) => (
          <p key={d.day}>
            {d.day} · {d.label} <strong>{d.warning}</strong>
          </p>
        ))}
      <ReviewedReport
        caseId={caseId}
        title="Parenting schedule"
        safe={schedulesFor(false).lines.join("\n")}
        internal={all.lines.join("\n")}
      />
      <h3 className="font-semibold">Confidential working drafts</h3>
      <p>
        Review included names, financial entries and selected schedule month
        before sharing. Supply reviewed local clauses. These drafts require
        professional completion.
      </p>
      <label>
        Jurisdiction and court
        <input
          className="lf-input"
          value={plan.jurisdiction || ""}
          onChange={(e) => change({ ...plan, jurisdiction: e.target.value })}
        />
      </label>
      <label>
        Draft type
        <select
          className="lf-input"
          value={template}
          onChange={(e) => selectTemplate(e.target.value as typeof template)}
        >
          {Object.keys(templates).map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <label>
        Firm-approved clauses for this draft
        <textarea
          className="lf-input"
          maxLength={10000}
          value={plan.clauses?.[template] || ""}
          onChange={(e) =>
            change({
              ...plan,
              clauses: { ...plan.clauses, [template]: e.target.value },
            })
          }
        />
      </label>
      {dirty && <strong>Preview includes unsaved checklist changes.</strong>}
      <ReviewedReport
        key={template}
        caseId={caseId}
        title={template}
        plain
        safe={report(template, false)}
        internal={report(template, true)}
      />
    </section>
  );
}
