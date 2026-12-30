import test from "node:test";
import assert from "node:assert/strict";
import { createBillingSchema } from "../src/lib/validators/billing.schema";
import { lineAmount, invoiceTotal } from "../src/lib/money";

test("line validation rejects incomplete, zero and unrepresentable quantities", () => {
  for (const quantity of [undefined, "", 0, -1, 0.0001, 1e8]) {
    assert.equal(
      createBillingSchema.shape.lineItems.safeParse([
        { description: "work", quantity, rate: 200 },
      ]).success,
      false,
    );
  }
});
test("totals use decimal half-up on each line, ignoring supplied amounts", () => {
  const lines = createBillingSchema.shape.lineItems.parse([
    { quantity: 1.5, rate: 200, description: "work", amount: 1 },
  ]);
  assert.equal("amount" in lines[0], false);
  assert.equal(lineAmount(1.5, 200), 300);
  assert.equal(
    invoiceTotal([1, 2].map(() => ({ amount: lineAmount(1, 1.005) }))),
    2.02,
  );
});
