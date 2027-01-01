import { z } from "zod";
import {
  getOrgFirmIds,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/auth-guard";
import { errorResponse, successResponse } from "@/lib/api/response";
import { prisma } from "@/lib/prisma";
import { planSchema } from "@/lib/family-plan";
import { entitledOr402 } from "@/lib/entitlement";

const request = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("save"),
      updatedAt: z.string().datetime(),
      plan: planSchema,
    })
    .strict(),
  z
    .object({
      action: z.literal("confirm"),
      updatedAt: z.string().datetime(),
      date: z.string().date(),
      title: z.string().trim().min(1).max(180),
    })
    .strict(),
  z
    .object({
      action: z.literal("dismiss"),
      updatedAt: z.string().datetime(),
      reason: z.string().trim().min(3).max(300),
    })
    .strict(),
]);
export async function POST(
  req: Request,
  { params }: { params: Promise<{ caseId: string }> },
) {
  const ctx = await getOrgFirmIds();
  if (!ctx?.firmId) return unauthorizedResponse();
  const { userId, firmId } = ctx;
  const lock = await entitledOr402(firmId);
  if (lock) return lock;
  const { caseId } = await params;
  const parsed = request.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return errorResponse("Check the names, dates and required fields.");
  const input = parsed.data;
  return prisma.$transaction(async (tx) => {
    const record = await tx.case.findFirst({
      where: { id: caseId, firmId, caseType: "FAMILY" },
    });
    if (!record) return errorResponse("Family matter not found", 404);
    const hearing = input.action !== "save";
    if (hearing && (!record.hearingReview || record.hearingDeadlineId))
      return errorResponse("This date has already been reviewed.", 409);
    if (
      hearing &&
      record.hearingOwnerId !== userId &&
      !["ADMIN", "PARTNER"].includes(ctx.role)
    )
      return forbiddenResponse();
    const claim = await tx.case.updateMany({
      where: {
        id: caseId,
        firmId,
        updatedAt: new Date(input.updatedAt),
        ...(hearing
          ? { hearingReview: record.hearingReview, hearingDeadlineId: null }
          : {}),
      },
      data:
        input.action === "save"
          ? { familyPlan: input.plan }
          : { hearingReview: null, hearingOwnerId: null },
    });
    if (!claim.count)
      return errorResponse("Matter changed. Reload and review again.", 409);
    if (input.action === "confirm") {
      const event = await tx.deadline.create({
        data: {
          caseId,
          firmId,
          title: input.title,
          dueDate: new Date(input.date + "T00:00:00.000Z"),
          deadlineType: "COURT_APPEARANCE",
          priority: "HIGH",
        },
      });
      await tx.case.update({
        where: { id: caseId },
        data: { hearingDeadlineId: event.id },
      });
    }
    await tx.auditLog.create({
      data: {
        firmId,
        userId,
        actorName: ctx.role,
        action: "family." + input.action,
        entity: "Case",
        entityId: caseId,
        entityLabel: record.caseNumber,
        details: input.action === "dismiss" ? input.reason : undefined,
      },
    });
    return successResponse({ saved: true });
  });
}
