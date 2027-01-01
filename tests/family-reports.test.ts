import { test } from "node:test";
import assert from "node:assert/strict";
import { ledger, parenting, type Entry } from "../src/lib/family-reports";
import { reported } from "../src/lib/family-plan";

const row: Entry = {
  kind: "Parenting exchange",
  title: "Exchange",
  date: "2030-05-01",
  parent: "Robin",
  amount: "",
  details: "",
  done: false,
  until: "",
  repeat: "Weekly",
};
test("A holiday override, weekly exception and a vacation count only undisputed assigned nights", () => {
  const rows: Entry[] = [
    { ...row, skip: ["2030-05-08"] },
    { ...row, kind: "Holiday", repeat: "Once", parent: "Jo" },
    {
      ...row,
      kind: "Vacation",
      parent: "Jo",
      date: "2030-05-03",
      until: "2030-05-05",
      repeat: "Once",
    },
  ];
  const held = parenting(rows, "2030-05", false);
  assert.equal(held.days[0].warning, "Resolve overlap");
  const selected = parenting(rows, "2030-05", true);
  assert.equal(selected.days[0].active[0].parent, "Jo");
  assert.equal(selected.days[7].active.length, 0);
  assert.ok(selected.summary.includes("Jo · 4 nights (57.1%)"));
  assert.equal(parenting(rows, "2032-05", true).days.length, 31);
});
test("A future obligation and a later payment do not change an earlier balance", () => {
  const data: Entry[] = [
    { ...row, kind: "Support due", amount: "450" },
    { ...row, kind: "Support paid", amount: "150" },
    { ...row, kind: "Support due", date: "2031-01-01", amount: "600" },
    { ...row, kind: "Support paid", date: "2031-01-02", amount: "310.35" },
  ];
  const first = ledger(data, "2030-05-01", "2030-05-31");
  assert.equal(first.balance, 30000);
  assert.equal(first.overdue, 30000);
  assert.equal(first.future, 60000);
  const next = ledger(data, "2031-01-01", "2031-01-31");
  assert.equal(next.balance, 58965);
  assert.equal(next.allocations.length, 3);
  assert.equal(next.monthly.length, 1);
});
test("Court notice prose and civil date commas", () => {
  assert.equal(
    reported(
      "Hearing May 18 at 9 am. File financial disclosure by May 8. Trial begins June 4.",
    ).length,
    3,
  );
  assert.equal(reported("Trial May 18, 2030").length, 1);
});
