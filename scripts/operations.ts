import { prisma } from "../src/lib/prisma";
import { notifyRequest } from "../src/lib/request-notifications";
import { finalizeClosure } from "../src/lib/closure";
import { syncSeatQuantity, seatCount } from "../src/lib/stripe";

async function run() {
  const [command, id, confirmation] = process.argv.slice(2);
  if (command === "finalize" && id && confirmation === "--reviewed") {
    await finalizeClosure(id);
    return;
  }
  if (command !== "reconcile")
    throw new Error("Choose reconcile or finalize <firmId> --reviewed");
  const waiting = await prisma.accessRequest.findMany({
    where: { status: "PENDING", notifiedAt: null },
    select: { id: true },
    take: 100,
    orderBy: { createdAt: "asc" },
  });
  for (const row of waiting)
    if (!(await notifyRequest(row.id))) {
      console.error("Operator notification remains pending", row.id);
      process.exitCode = 1;
      break;
    }
  const firms = await prisma.firm.findMany({
    where: {
      OR: [
        { stripeSubscriptionId: { not: null } },
        { closureRequestedAt: { not: null } },
      ],
    },
    select: { id: true, closureRequestedAt: true, subscriptionStatus: true },
  });
  for (const firm of firms) {
    if (firm.closureRequestedAt) {
      console.info("Review closure", firm.id, firm.closureRequestedAt);
    } else if (
      ["active", "trialing", "past_due"].includes(firm.subscriptionStatus || "")
    ) {
      await syncSeatQuantity(firm.id);
      const current = await prisma.firm.findUniqueOrThrow({
        where: { id: firm.id },
        select: { subscribedSeats: true },
      });
      if (current.subscribedSeats !== (await seatCount(firm.id))) {
        console.error("Seat reconciliation pending", firm.id);
        process.exitCode = 1;
      }
    }
  }
}
run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
