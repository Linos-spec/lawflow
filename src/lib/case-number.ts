import type { Prisma } from "@prisma/client";

// Call within the transaction that inserts the matter. Deleted and imported
// matters can leave gaps, so a row count alone isn't a unique number.
export async function allocateCaseNumber(
  tx: Prisma.TransactionClient,
  firmId: string,
  source: "manual" | "converted",
) {
  await tx.$queryRaw`SELECT id FROM "Firm" WHERE id = ${firmId} FOR UPDATE`;
  let n = await tx.case.count({ where: { firmId } });
  const year = new Date().getFullYear();
  for (;;) {
    const serial = String(++n);
    const value =
      source === "manual"
        ? `LF-${year}-${serial.padStart(3, "0")}`
        : `${year}-${serial.padStart(4, "0")}`;
    if (
      !(await tx.case.findFirst({
        where: { firmId, caseNumber: value },
        select: { id: true },
      }))
    )
      return value;
  }
}
