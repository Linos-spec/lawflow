import { entitledOr402 } from "@/lib/entitlement";
import { z } from "zod";
import {
  getAuthSession,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/auth-guard";
import { can } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { currentScreen } from "@/lib/conflict-review";
import { successResponse, errorResponse } from "@/lib/api/response";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ leadId: string }> },
) {
  const user = (await getAuthSession())?.user;
  if (!user?.firmId) return unauthorizedResponse();
  if (!can(user.role, "conflict.review")) return forbiddenResponse();
  const block = await entitledOr402(user.firmId);
  if (block) return block;
  const input = z
    .object({
      version: z.string(),
      decision: z.enum(["CLEAR", "WAIVED", "CONFLICT"]),
      note: z.string().trim().min(8).max(1500),
    })
    .strict()
    .safeParse(await req.json().catch(() => null));
  if (!input.success)
    return errorResponse(
      "Enter a decision and a reason of at least 8 characters.",
    );
  const { version, decision, note } = input.data;
  const { leadId } = await params;
  const firmId = user.firmId;
  return prisma.$transaction(async (tx) => {
    const lead = await tx.lead.findFirst({
      where: { id: leadId, firmId, convertedClientId: null },
    });
    if (!lead) return errorResponse("Open lead not found", 404);
    const check = await currentScreen(tx, lead);
    if (check.version !== version || !check.blocked)
      return errorResponse("Reload and review the current matches.", 409);
    if (check.status === "CONFLICT" && decision === "CLEAR")
      return errorResponse(
        "A direct conflict requires a documented waiver or a hold.",
      );
    const changed = await tx.lead.updateMany({
      where: {
        id: leadId,
        firmId,
        updatedAt: lead.updatedAt,
        convertedClientId: null,
      },
      data: { conflictStatus: decision },
    });
    if (!changed.count)
      return errorResponse("Lead changed. Reload before reviewing.", 409);
    await tx.conflictCheck.create({
      data: {
        leadId,
        firmId,
        status: decision,
        matches: check.matches,
        matchCount: check.matchCount,
        searchedNames: check.searchedNames,
        reviewed: true,
        reviewedBy: user.id,
        reviewNote: note,
        reviewVersion: check.reviewVersion,
      },
    });
    await tx.intakeEvent.create({
      data: {
        leadId,
        firmId,
        type: "conflict_review",
        actorId: user.id,
        actorLabel: user.name || user.email || user.id,
        note: decision + " — " + note,
      },
    });
    return successResponse({ decision });
  });
}
