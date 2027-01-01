import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getOrgFirmIds, unauthorizedResponse } from "@/lib/auth-guard";
import { entitledOr402 } from "@/lib/entitlement";
import { errorResponse, successResponse } from "@/lib/api/response";
import { validZone } from "@/lib/event-time";
const schema = z
  .object({
    action: z.enum(["Reschedule", "Adjourn", "Complete", "Cancel"]),
    reason: z.string().trim().min(3).max(500),
    updatedAt: z.string().datetime(),
    date: z.string().date().optional(),
    time: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .optional(),
    zone: z.string().max(80).optional(),
    location: z.string().trim().max(500).optional(),
    source: z.string().trim().max(300).optional(),
    distinct: z.boolean().optional(),
    allDay: z.boolean().optional(),
  })
  .strict();
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await getOrgFirmIds();
  if (!ctx?.firmId) return unauthorizedResponse();
  const { firmId, userId } = ctx;
  const locked = await entitledOr402(firmId);
  if (locked) return locked;
  const { id } = await params;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return errorResponse("Check the event details and enter a reason.");
  const data = parsed.data;
  const move = data.action === "Reschedule" || data.action === "Adjourn";
  if (
    move &&
    (!data.date || (data.time ? !validZone(data.zone) : !data.allDay))
  )
    return errorResponse(
      "Verify the date, local time and time zone or confirm all-day.",
    );
  return prisma.$transaction(async (tx) => {
    const ref = await tx.deadline.findFirst({
      where: { id, firmId },
      select: { caseId: true },
    });
    if (!ref) return errorResponse("Event not found", 404);
    const { caseId } = ref;
    await tx.$queryRaw`SELECT id FROM "Case" WHERE id=${caseId} AND "firmId"=${firmId} FOR UPDATE`;
    const old = await tx.deadline.findFirst({ where: { id, firmId, caseId } });
    if (
      !old ||
      old.updatedAt.toISOString() !== data.updatedAt ||
      !["PENDING", "OVERDUE"].includes(old.status)
    )
      return errorResponse("Event changed. Reload and review.", 409);
    if (old.calendlyEventUri)
      return errorResponse("Manage this booking in Calendly.", 409);
    const dueDate = move ? new Date(data.date!) : old.dueDate;
    if (
      move &&
      !data.distinct &&
      (await tx.deadline.count({
        where: {
          caseId,
          firmId,
          id: { not: id },
          status: { not: "CANCELLED" },
          dueDate: { gte: dueDate, lt: new Date(+dueDate + 86400000) },
        },
      }))
    )
      return errorResponse(
        "Check other events on this day and confirm this is distinct.",
        409,
      );
    const entry = {
      at: new Date().toISOString(),
      userId,
      action: data.action,
      reason: data.reason,
      previousDate: old.dueDate.toISOString(),
      time: old.eventTime,
      zone: old.eventZone,
      location: old.eventLocation,
      source: old.eventSource,
    };
    const revisions = [
      ...(Array.isArray(old.revisions) ? old.revisions : []),
      entry,
    ];
    // Legacy preparation tasks did not carry a foreign key. Match only
    // the unique copy produced alongside this hearing, never by title alone.
    if (old.notes) {
      const legacy = await tx.task.findMany({
        where: {
          caseId,
          firmId,
          reminderFor: null,
          title: "Prepare for " + old.title,
          description: old.notes,
          status: { notIn: ["DONE", "CANCELLED"] },
          createdAt: {
            gte: new Date(+old.createdAt - 5000),
            lte: new Date(+old.createdAt + 5000),
          },
        },
      });
      if (legacy.length === 1)
        await tx.task.update({
          where: { id: legacy[0].id },
          data: { reminderFor: id },
        });
    }
    const updated = await tx.deadline.update({
      where: { id, firmId },
      data: {
        sequence: { increment: 1 },
        revisions,
        status: move
          ? "PENDING"
          : data.action === "Complete"
            ? "COMPLETED"
            : "CANCELLED",
        ...(move
          ? {
              dueDate,
              eventTime: data.time || null,
              eventZone: data.time ? data.zone : null,
              eventLocation: data.location ?? old.eventLocation,
              eventSource: data.source ?? old.eventSource,
            }
          : {}),
      },
    });
    const reminders = await tx.task.findMany({
      where: {
        firmId,
        caseId,
        reminderFor: id,
        status: { notIn: ["DONE", "CANCELLED"] },
      },
    });
    for (const t of reminders)
      await tx.task.update({
        where: { id: t.id },
        data: move
          ? {
              dueDate: new Date(
                +dueDate - (+old.dueDate - +(t.dueDate || old.dueDate)),
              ),
              description: [
                data.time,
                data.zone,
                updated.eventLocation,
                updated.eventSource,
              ]
                .filter(Boolean)
                .join(" · "),
            }
          : { status: data.action === "Complete" ? "DONE" : "CANCELLED" },
      });
    await tx.auditLog.create({
      data: {
        firmId,
        userId,
        actorName: ctx.role,
        action: "deadline." + data.action.toLowerCase(),
        entity: "Deadline",
        entityId: id,
        entityLabel: old.title,
        details: JSON.stringify({ ...entry, dueDate }),
      },
    });
    return successResponse(updated);
  });
}
