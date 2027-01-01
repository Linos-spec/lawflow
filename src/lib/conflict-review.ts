import { createHash } from "node:crypto";
import type { Lead, Prisma } from "@prisma/client";
import { runConflictCheck } from "./conflict-check";

export async function currentScreen(db: Prisma.TransactionClient, lead: Lead) {
  const { id: leadId, firmId } = lead;
  const check = await runConflictCheck(
    {
      firmId,
      name: lead.name,
      aliases: lead.aliases,
      adverseParties: lead.adverseParties,
      excludeLeadId: leadId,
    },
    db,
  );
  const version = createHash("sha256")
    .update(JSON.stringify([leadId, check]))
    .digest("hex");
  const last = await db.conflictCheck.findFirst({
    where: { firmId, leadId, reviewed: true },
    orderBy: { createdAt: "desc" },
  });
  const approved =
    last?.reviewVersion === version &&
    last.status === lead.conflictStatus &&
    ["WAIVED", "CLEAR"].includes(last.status);
  const blocked =
    !approved &&
    (lead.conflictStatus !== "CLEAR" || check.status !== "CLEAR" || !!last);
  return {
    ...check,
    reviewVersion: version,
    version: version + "." + lead.updatedAt.toISOString(),
    blocked,
    approved,
    last,
  };
}
