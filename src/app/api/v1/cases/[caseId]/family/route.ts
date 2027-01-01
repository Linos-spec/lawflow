import { validZone } from "@/lib/event-time";
import { z } from "zod";
import {
  getOrgFirmIds,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/auth-guard";
import { errorResponse, successResponse } from "@/lib/api/response";
import { prisma } from "@/lib/prisma";
import { reported, planSchema } from "@/lib/family-plan";
import { entitledOr402 } from "@/lib/entitlement";

const request = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("assign"),
    index: z.number().int().nonnegative(),
    owner: z.string().min(1),
    updatedAt: z.string().datetime(),
  }),
  z.object({
    action: z.literal("split"),
    index: z.number().int().nonnegative().default(0),
    updatedAt: z.string().datetime(),
    text: z.string().trim().min(1).max(3000),
  }),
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
      index: z.number().int().nonnegative().default(0),
      time: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
        .or(z.literal(""))
        .optional(),
      zone: z.string().trim().max(80).optional(),
      location: z.string().max(500).optional(),
      judge: z.string().max(150).optional(),
      source: z.string().max(300).optional(),
      type: z
        .enum([
          "COURT_APPEARANCE",
          "FILING",
          "DISCOVERY",
          "CLIENT_MEETING",
          "OTHER",
        ])
        .default("COURT_APPEARANCE"),
      link: z.string().optional(),
      distinct: z.boolean().optional(),
      remind: z.string().date().optional(),
      updatedAt: z.string().datetime(),
      date: z.string().date(),
      title: z.string().trim().min(1).max(180),
    })
    .strict(),
  z
    .object({
      action: z.literal("dismiss"),
      index: z.number().int().nonnegative().default(0),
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
    await tx.$queryRaw`SELECT id FROM "Case" WHERE id = ${caseId} AND "firmId" = ${firmId} FOR UPDATE`;
    const record = await tx.case.findFirst({
      where: { id: caseId, firmId, caseType: "FAMILY" },
    });
    if (!record) return errorResponse("Family matter not found", 404);
    const hearing = input.action !== "save";
    if (hearing && (!record.hearingReview || record.hearingDeadlineId))
      return errorResponse("This date has already been reviewed.", 409);
    const events = reported(record.hearingReview);
    const index = input.action === "save" ? 0 : input.index;
    const ownersByEvent = events.map(
      (_, i) => record.hearingOwners[i] || record.hearingOwnerId || userId,
    );
    const eventOwner = ownersByEvent[index];
    const source = events[index];
    if (hearing && !source) return errorResponse("Select an open event.", 409);
    if (
      hearing &&
      eventOwner !== userId &&
      !["ADMIN", "PARTNER"].includes(ctx.role)
    )
      return forbiddenResponse();
    if (input.action === "assign") {
      if (!(await tx.user.findFirst({ where: { id: input.owner, firmId } })))
        return errorResponse("Select a firm member.", 400);
      ownersByEvent[index] = input.owner;
    } else if (hearing) {
      const replacements = input.action === "split" ? reported(input.text) : [];
      if (input.action === "split" && replacements.length < 2)
        return errorResponse("Put each separate event on its own line.", 400);
      events.splice(index, 1, ...replacements);
      ownersByEvent.splice(index, 1, ...replacements.map(() => eventOwner));
    }
    if (input.action === "save") {
      const owners = [
        ...new Set(
          input.plan.documents
            .map((d) => d.reviewer)
            .filter((id): id is string => !!id),
        ),
      ];
      if (
        owners.length !==
        (await tx.user.count({ where: { firmId, id: { in: owners } } }))
      )
        return errorResponse("Choose a reviewer from this firm.", 400);
      for (const item of input.plan.documents) {
        if (
          item.documentId &&
          !(await tx.document.findFirst({
            where: {
              firmId,
              caseId,
              id: item.documentId,
              ...(item.versionId
                ? { versions: { some: { id: item.versionId } } }
                : {}),
            },
          }))
        )
          return errorResponse(
            "Choose a file and version on this matter.",
            400,
          );
      }
    }
    if (input.action === "confirm") {
      if (input.time && !validZone(input.zone))
        return errorResponse(
          "Use a time zone such as America/Toronto or UTC.",
          400,
        );
      if (input.remind && input.remind > input.date)
        return errorResponse(
          "The reminder must be on or before the event.",
          400,
        );
      const same = await tx.deadline.findMany({
        where: {
          caseId,
          firmId,
          status: { not: "CANCELLED" },
          dueDate: {
            gte: new Date(input.date),
            lt: new Date(Date.parse(input.date) + 86400000),
          },
        },
      });
      if (input.link && !same.some((d) => d.id === input.link))
        return errorResponse("Choose a current event on this date.", 409);
      if (!input.link && same.length && !input.distinct)
        return errorResponse(
          "An event already exists. Link it or confirm a distinct event.",
          409,
        );
    }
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
          : {
              hearingReview: events.join("\n") || null,
              hearingOwnerId: ownersByEvent[0] ?? null,
              hearingOwners: ownersByEvent,
            },
    });
    if (!claim.count)
      return errorResponse("Matter changed. Reload and review again.", 409);
    if (input.action === "confirm") {
      const details = [
        input.time && [input.time, input.zone].join(" "),
        input.location,
        input.judge && "Judge " + input.judge,
        input.source && "Notice " + input.source,
        "Reported · " + source,
      ]
        .filter(Boolean)
        .join(" · ");
      const timing = {
        eventTime: input.time || undefined,
        eventZone: input.time ? input.zone : undefined,
        eventLocation: input.location || undefined,
        eventJudge: input.judge || undefined,
        eventSource: input.source || undefined,
        eventOwnerId: eventOwner,
      };
      const event = input.link
        ? await tx.deadline.update({
            where: { id: input.link },
            data: {
              ...timing,
              notes: [
                (await tx.deadline.findUnique({ where: { id: input.link } }))
                  ?.notes,
                details,
              ]
                .filter(Boolean)
                .join("\n"),
            },
          })
        : await tx.deadline.create({
            data: {
              caseId,
              firmId,
              title: input.title,
              dueDate: new Date(input.date + "T00:00:00.000Z"),
              deadlineType: input.type,
              ...timing,
              notes: details,
              priority: "HIGH",
            },
          });
      if (input.remind)
        await tx.task.create({
          data: {
            firmId,
            caseId,
            title: "Prepare for " + event.title,
            description: details,
            priority: "HIGH",
            assigneeId: eventOwner,
            dueDate: new Date(input.remind),
          },
        });
      if (!events.length)
        await tx.case.update({
          where: { id: caseId },
          data: { hearingDeadlineId: event.id },
        });
    }
    if (input.action === "save") {
      const reminders = [
        ...input.plan.documents
          .filter(
            (d) => d.due && !["Reviewed", "Not applicable"].includes(d.status),
          )
          .map((d) => ({
            title: "Disclosure · " + d.name,
            dueDate: new Date(d.due!),
            assigneeId: d.reviewer || record.responsibleAttorneyId || userId,
          })),
        ...(input.plan.records ?? [])
          .filter((r) => r.kind === "Court order" && !r.done)
          .map((r) => ({
            title: "Verify compliance · " + r.title,
            dueDate: new Date(r.date),
            assigneeId: record.responsibleAttorneyId || userId,
          })),
      ];
      const active = await tx.task.findMany({
        where: {
          caseId,
          firmId,
          stepKey: "family-followup",
          status: { notIn: ["CANCELLED", "DONE"] },
        },
      });
      for (const task of reminders) {
        const prior = active.findIndex(
          (t) =>
            t.title === task.title &&
            t.dueDate?.getTime() === +task.dueDate &&
            t.assigneeId === task.assigneeId,
        );
        if (prior !== -1) active.splice(prior, 1);
        else
          await tx.task.create({
            data: {
              ...task,
              stepKey: "family-followup",
              caseId,
              firmId,
              priority: "HIGH",
            },
          });
      }
      if (active.length)
        await tx.task.updateMany({
          where: { firmId, caseId, id: { in: active.map((t) => t.id) } },
          data: { status: "CANCELLED" },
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
        details:
          input.action === "dismiss"
            ? source + " · " + input.reason
            : hearing
              ? source
              : undefined,
      },
    });
    return successResponse({ saved: true });
  });
}
