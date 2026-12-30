import Decimal from "decimal.js";

// Round each line once, half-up to cents. Sum the rounded lines.
export function lineAmount(quantity: Decimal.Value, rate: Decimal.Value) {
  return new Decimal(quantity)
    .times(rate)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
    .toNumber();
}
export function invoiceTotal(lines: { amount: number }[]) {
  return lines
    .reduce((sum, line) => sum.plus(line.amount), new Decimal(0))
    .toNumber();
}
