import { prisma } from "./prisma";
import { stripe, stripeConfigured } from "./stripe";

export const retrievalDays = 60;
export function retrievalEnd(date: Date) {
  return new Date(date.getTime() + retrievalDays * 86400000);
}

async function billingClear(
  customer: string | null,
  subscription: string | null,
  status: string | null,
) {
  if (status && !["canceled", "incomplete_expired"].includes(status))
    return false;
  if (!customer) return !subscription;
  if (!stripeConfigured()) return false;
  const api = stripe();
  const open = await api.checkout.sessions.list({
    customer,
    status: "open",
    limit: 1,
  });
  if (open.data.length) return false;
  for await (const sub of api.subscriptions.list({ customer, status: "all" })) {
    if (!["canceled", "incomplete_expired"].includes(sub.status)) return false;
  }
  return true;
}

export async function requestClosure(
  firmId: string,
  userId: string,
  confirm: string,
) {
  const actor = await prisma.user.findFirstOrThrow({
    where: { id: userId, firmId, role: "ADMIN" },
    select: { name: true },
  });
  const firm = await prisma.firm.findFirstOrThrow({
    where: { id: firmId, users: { some: { id: userId, role: "ADMIN" } } },
  });
  if (firm.name !== confirm) throw new Error("Enter the exact firm name.");
  if (firm.closureRequestedAt) return retrievalEnd(firm.closureRequestedAt);
  if (!firm.exportedAt)
    throw new Error("Download and verify your archive first.");
  if (
    !(await billingClear(
      firm.stripeCustomerId,
      firm.stripeSubscriptionId,
      firm.subscriptionStatus,
    ))
  )
    throw new Error(
      "Finish cancellation in Plan & Billing and wait for any active period or checkout to end.",
    );
  const now = new Date();
  await prisma.$transaction([
    prisma.firm.update({
      where: { id: firmId, updatedAt: firm.updatedAt },
      data: { closureRequestedAt: now },
    }),
    prisma.auditLog.create({
      data: {
        firmId,
        userId,
        actorName: actor.name,
        action: "firm.closure_requested",
        entity: "Firm",
        entityId: firmId,
      },
    }),
  ]);
  return retrievalEnd(now);
}

// Operator-reviewed finalization after the retrieval period. Never delete a parent organization.
export async function finalizeClosure(firmId: string) {
  const firm = await prisma.firm.findUniqueOrThrow({ where: { id: firmId } });
  if (
    !firm.closureRequestedAt ||
    retrievalEnd(firm.closureRequestedAt) > new Date()
  )
    throw new Error("Retrieval period incomplete");
  if (
    !(await billingClear(
      firm.stripeCustomerId,
      firm.stripeSubscriptionId,
      firm.subscriptionStatus,
    ))
  )
    throw new Error("Billing unresolved");
  await prisma.$transaction(
    async (tx) => {
      await tx.user.deleteMany({ where: { firmId } });
      await tx.auditLog.deleteMany({ where: { firmId } });
      await tx.accessRequest.deleteMany({ where: { firmId } });
      await tx.firm.delete({
        where: { id: firmId, updatedAt: firm.updatedAt },
      });
    },
    { isolationLevel: "Serializable" },
  );
}
