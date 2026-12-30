import { prisma } from "./prisma";
import { invoiceTotal, lineAmount } from "./money";
import type { CreateBillingInput } from "./validators/billing.schema";

type Input = {
  firmId: string;
  userId: string;
  caseId: string;
  requestId?: string;
  dueDate: Date;
  notes?: string;
  manual?: CreateBillingInput;
};

export class InvoiceError extends Error {}

export async function createInvoice(input: Input) {
  const { firmId, caseId, userId, requestId, dueDate, manual } = input;
  const include = {
    lineItems: true,
    client: { select: { name: true } },
    case: { select: { title: true } },
  };
  return prisma.$transaction(async (tx) => {
    // Serialize both creation paths for this firm. Keep other firms independent.
    await tx.$queryRaw`SELECT id FROM "Firm" WHERE id = ${firmId} FOR UPDATE`;
    if (requestId) {
      const prior = await tx.billingRecord.findUnique({
        where: { firmId_requestId: { firmId, requestId } },
        include,
      });
      if (prior) {
        if (prior.caseId !== caseId)
          throw new InvoiceError(
            "Request already used for a different matter.",
          );
        return prior;
      }
    }
    const matter = await tx.case.findFirst({
      where: { id: caseId, firmId },
      select: { clientId: true },
    });
    if (!matter || (manual && matter.clientId !== manual.clientId))
      throw new InvoiceError("Select the client associated with this matter.");

    const lines = manual
      ? manual.lineItems.map(({ description, quantity, rate }) => ({
          description,
          quantity,
          rate,
          amount: lineAmount(quantity, rate),
        }))
      : await (async () => {
          // Claim before reading values so edits cannot change the price mid-invoice.
          const rows = await tx.timeEntry.updateManyAndReturn({
            where: { caseId, firmId, billable: true, billed: false },
            data: { billed: true },
          });
          return rows
            .sort((a, b) => a.date.getTime() - b.date.getTime())
            .map((e) => ({
              timeEntryId: e.id,
              description:
                e.date.toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  timeZone: "UTC",
                }) +
                " — " +
                e.description,
              quantity: e.hours,
              rate: e.rate,
              amount: lineAmount(e.hours.toString(), e.rate.toString()),
            }));
        })();
    if (!lines.length)
      throw new InvoiceError("No unbilled billable time on this matter.");
    const totalAmount = invoiceTotal(lines);
    if (!Number.isSafeInteger(Math.round(totalAmount * 100)))
      throw new InvoiceError("Invoice total exceeds the supported range.");
    const firm = await tx.firm.update({
      where: { id: firmId },
      data: { invoiceCounter: { increment: 1 } },
      select: { invoiceCounter: true },
    });
    const invoiceNumber = "INV-" + String(firm.invoiceCounter).padStart(4, "0");
    const record = await tx.billingRecord.create({
      data: {
        firmId,
        caseId,
        requestId,
        invoiceNumber,
        clientId: matter.clientId,
        dueDate,
        billingType: manual?.billingType ?? "HOURLY",
        notes: input.notes || null,
        totalAmount,
        lineItems: { create: lines },
      },
      include,
    });
    const actor = await tx.user.findFirstOrThrow({
      where: { id: userId, firmId },
      select: { name: true },
    });
    await tx.auditLog.create({
      data: {
        firmId,
        userId,
        actorName: actor.name,
        action: "invoice.create",
        category: "data",
        entity: "Invoice",
        entityId: record.id,
        entityLabel: invoiceNumber,
        details: "$" + totalAmount.toFixed(2),
      },
    });
    return record;
  });
}
