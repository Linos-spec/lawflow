import type { Prisma } from "@prisma/client";
import { createHash } from "node:crypto";
import { runConflictCheck } from "./conflict-check";
import { z } from "zod";
export async function matterScreen(
  db: Prisma.TransactionClient,
  firmId: string,
  input: {
    clientId?: string;
    name?: string;
    aliases?: string[];
    opposingParties?: string[];
    caseId?: string;
  },
) {
  const client = input.clientId
    ? await db.client.findFirstOrThrow({
        where: { firmId, id: input.clientId },
        select: { name: true, aliases: true },
      })
    : null;
  const check = await runConflictCheck(
    {
      firmId,
      clientId: input.clientId,
      caseId: input.caseId,
      name: client?.name ?? input.name ?? "",
      aliases: client?.aliases ?? input.aliases,
      adverseParties: input.opposingParties,
    },
    db,
  );
  const version = createHash("sha256")
    .update(JSON.stringify([firmId, check]))
    .digest("hex");
  return { ...check, version };
}
export function reviewFor(
  check: Awaited<ReturnType<typeof matterScreen>>,
  allowed: boolean,
  review: unknown,
) {
  if (check.status === "CLEAR") return "No name matches";
  const result = z
    .object({
      version: z.literal(check.version),
      decision: z.enum(["CLEAR", "WAIVED"]),
      note: z.string().trim().min(8).max(1500),
    })
    .safeParse(review);
  if (
    !allowed ||
    !result.success ||
    (check.status === "CONFLICT" && result.data.decision !== "WAIVED")
  )
    return null;
  return JSON.stringify({
    decision: result.data.decision,
    note: result.data.note,
    matches: check.matches,
  });
}

export function partyDecision(
  check: Awaited<ReturnType<typeof runConflictCheck>>,
  target: unknown,
  allowed: boolean,
  review: unknown,
) {
  const version = createHash("sha256")
    .update(JSON.stringify([target, check]))
    .digest("hex");
  const decision = reviewFor({ ...check, version }, allowed, review);
  const blocked = Response.json(
    {
      success: false,
      error: "Review the matching records before saving.",
      review: {
        version,
        allowed,
        direct: check.status === "CONFLICT",
        matches: check.matches.map((m) => m.reason),
        decision: "",
        note: "",
      },
    },
    { status: 409 },
  );
  return { decision, blocked };
}
