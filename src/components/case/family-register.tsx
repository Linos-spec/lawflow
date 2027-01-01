import { categories, type Plan } from "@/lib/family-plan";
type Entry = NonNullable<Plan["records"]>[number];
const financial = [
  "Income",
  "Expense",
  "Asset",
  "Liability",
  "Support due",
  "Support paid",
];
const schedules = ["Parenting exchange", "Holiday"];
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
function download(title: keyof typeof templates, plan: Plan) {
  const lines = [
    title + " — confidential working draft",
    "For lawyer review. Verify all details before use.",
    "",
    ...plan.parties.map(
      (p) => p.role + " · " + p.name + " · " + (p.relationship || ""),
    ),
    ...templates[title].map(
      (h) => "\n" + h + "\n[Enter proposed terms or verified information]",
    ),
    "\nWorking notes",
  ];
  for (const r of plan.records || []) {
    if (title === "Financial statement" && !financial.includes(r.kind))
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
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }),
  );
  a.download = title + ".txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function dates(r: Entry) {
  if (!r.date || r.repeat === "Once") return [r.date];
  const start = new Date(r.date + "T00:00:00Z");
  if (!Number.isFinite(+start)) return [];
  const days = [];
  for (let i = 0; i < 52; i++) {
    const next = new Date(start);
    if (r.repeat === "Weekly" || r.repeat === "Every two weeks")
      next.setUTCDate(
        start.getUTCDate() + i * (r.repeat === "Weekly" ? 7 : 14),
      );
    else {
      next.setUTCDate(1);
      next.setUTCMonth(
        start.getUTCMonth() + i * (r.repeat === "Monthly" ? 1 : 12),
      );
      const last = new Date(next);
      last.setUTCMonth(next.getUTCMonth() + 1, 0);
      next.setUTCDate(Math.min(start.getUTCDate(), last.getUTCDate()));
    }
    const day = next.toISOString().slice(0, 10);
    if (r.until && day > r.until) break;
    days.push(day);
  }
  return days;
}
export function FamilyRegister({
  plan,
  change,
}: {
  plan: Plan;
  change: (p: Plan) => void;
}) {
  const rows = plan.records ?? [];
  const set = (records: Entry[]) => change({ ...plan, records });
  const sum = (kind: string) =>
    rows
      .filter((r) => r.kind === kind)
      .reduce((n, r) => n + Math.round(100 * Number(r.amount || 0)), 0);
  const money = (n: number) => (n / 100).toFixed(2);
  const balance = sum("Support due") - sum("Support paid");
  const schedule = rows
    .filter((r) => schedules.includes(r.kind))
    .flatMap((r) => dates(r).map((date) => ({ date, r })))
    .sort((a, b) => a.date.localeCompare(b.date));
  return (
    <section className="border-t pt-4 space-y-3">
      <h3 className="font-semibold">Family records</h3>
      <p>
        Use one currency per matter. Enter each actual payment and obligation
        separately. Balances include all recorded amounts.
      </p>
      <div className="grid sm:grid-cols-3 gap-2">
        {financial.map((kind) => (
          <div className="rounded bg-slate-50 p-2" key={kind}>
            {kind} · {money(sum(kind))}
          </div>
        ))}
      </div>
      <p className="font-semibold">Support balance · {money(balance)}</p>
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
                {r.repeat !== "Once" && (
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
      {schedule.length > 0 && (
        <details>
          <summary>Parenting schedule · first 52 dates per series</summary>
          <p>
            Check overlapping holiday and regular arrangements. These dates stay
            in the matter and do not create court deadlines.
          </p>
          {schedule.map(({ date, r }, i) => (
            <p key={i}>
              {date} · {r.title} · {r.details}
            </p>
          ))}
        </details>
      )}
      <h3 className="font-semibold">Download confidential working drafts</h3>
      <p>
        These editable text files include current entries. Review and complete
        them before sharing.
      </p>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(templates) as (keyof typeof templates)[]).map((t) => (
          <button
            key={t}
            className="lf-btn lf-btn-outline"
            onClick={() => download(t, plan)}
          >
            {t}
          </button>
        ))}
      </div>
    </section>
  );
}
