import { createHash } from "node:crypto";
import { syncTasks } from "@/lib/family-tasks";
import { validZone } from "@/lib/event-time";
import { z } from "zod";
import {
  getOrgFirmIds,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/auth-guard";
import { errorResponse, successResponse } from "@/lib/api/response";
import { prisma } from "@/lib/prisma";
import { can } from "@/lib/rbac";
import { runConflictCheck } from "@/lib/conflict-check";
import { partyDecision } from "@/lib/matter-screen";
import {
  reported,
  reviewItems,
  dateMismatch,
  planSchema,
  withOpponents,
  initialPlan,
} from "@/lib/family-plan";
import { entitledOr402 } from "@/lib/entitlement";

const request = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("decline"),
    id: z.string(),
    reason: z.string().trim().min(8).max(500),
    updatedAt: z.string().datetime(),
  }),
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
      review: z.unknown().optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal("confirm"),
      reconciled: z.boolean().optional(),
      allDay: z.boolean().optional(),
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
      correction: z.string().trim().max(300).optional(),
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
      reconciled: z.literal(true),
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
    if (input.action === "decline") {
      if (!can(ctx.role, "conflict.review")) return forbiddenResponse();
      const removed = await tx.partyChange.deleteMany({
        where: { caseId, firmId, id: input.id },
      });
      if (!removed.count) return errorResponse("Already resolved.", 409);
      await tx.auditLog.create({
        data: {
          firmId,
          userId,
          actorName: ctx.role,
          action: "family.party.declined",
          entity: "Case",
          entityId: caseId,
          details: input.id + " · " + input.reason,
        },
      });
      return successResponse({ saved: true });
    }
    const hearing = input.action !== "save";
    if (hearing && (!record.hearingReview || record.hearingDeadlineId))
      return errorResponse("This date has already been reviewed.", 409);
    if (record.updatedAt.getTime() !== Date.parse(input.updatedAt))
      return errorResponse("Matter changed. Reload and review again.", 409);
    const items = reviewItems(
      record.hearingReview,
      record.hearingOwners,
      record.hearingOwnerId || userId,
    );
    const events = items.map((v) => v.source);
    const index = input.action === "save" ? 0 : input.index;
    const ownersByEvent = items.map((v) => v.owner);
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
    let resolved: string | undefined;
    let decision: string | null = null;
    const priorPlan = planSchema.safeParse(record.familyPlan);
    const previous = withOpponents(
      priorPlan.success ? priorPlan.data : initialPlan(record.matterSubtype),
      record.opposingParties,
    );
    if (input.action === "save") {
      const parties = input.plan.parties;
      const ids = parties
        .filter((p) => p.role === "Child" && p.childId)
        .map((p) => p.childId);
      if (
        ids.length !== new Set(ids).size ||
        input.plan.records?.some((r) => r.childId && !ids.includes(r.childId))
      )
        return errorResponse(
          "Reassign the child's schedule before removing or changing this person.",
          400,
        );
      input.plan.handoffHistory = previous.handoffHistory;
      if (JSON.stringify(parties) !== JSON.stringify(previous.parties)) {
        const changed = parties.filter(
          (p) =>
            !previous.parties.some(
              (v) =>
                v.role === p.role &&
                v.name === p.name &&
                (v.aliases || "") === (p.aliases || "") &&
                (v.relationship || "") === (p.relationship || ""),
            ),
        );
        const names = (p: (typeof parties)[number]) => [
          p.name,
          ...(p.aliases || "")
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean),
        ];
        const check = await runConflictCheck(
          {
            firmId,
            caseId,
            name: "",
            aliases: changed
              .filter((p) => p.role !== "Opposing party")
              .flatMap(names),
            adverseParties: changed
              .filter((p) => p.role === "Opposing party")
              .flatMap(names),
          },
          tx,
        );
        const result = partyDecision(
          check,
          [firmId, caseId, input.updatedAt, parties],
          can(ctx.role, "conflict.review"),
          input.review,
        );
        const baseline = createHash("sha256")
          .update(JSON.stringify([previous.parties, parties]))
          .digest("hex");
        if (!result.decision) {
          const queued = await tx.partyChange.upsert({
            where: { caseId_baseline: { caseId, baseline } },
            create: {
              caseId,
              firmId,
              requestedBy: userId,
              baseline,
              proposed: parties,
            },
            update: {},
          });
          await tx.auditLog.create({
            data: {
              firmId,
              userId,
              actorName: ctx.role,
              action: "family.party.held",
              entity: "Case",
              entityId: caseId,
              details: queued.id,
            },
          });
          return result.blocked;
        }
        resolved = baseline;
        decision = result.decision;
      }
      input.plan.handoffBy = previous.handoffBy;
      input.plan.handoffAt = previous.handoffAt;
      if (input.plan.handoff !== previous.handoff) {
        if (
          ["Access delivered", "Access confirmed"].includes(
            input.plan.handoff || "",
          ) &&
          (!record.portalEnabled ||
            !record.portalToken ||
            (record.portalExpiresAt && record.portalExpiresAt <= new Date()) ||
            !(await tx.firm.count({
              where: { id: firmId, portalEnabled: true },
            })))
        )
          return errorResponse(
            "Enable current portal access before recording delivery or confirmation.",
            409,
          );
        input.plan.handoffBy = userId;
        input.plan.handoffAt = new Date().toISOString();
      }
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
        const old = previous.documents.find(
          (d) => d.documentId && d.documentId === item.documentId,
        );
        item.reviewHistory = old?.reviewHistory;
        if (
          item.documentId &&
          item.status === "Reviewed" &&
          (!item.versionId ||
            !(await tx.document.count({
              where: {
                firmId,
                caseId,
                id: item.documentId,
                currentVersionId: item.versionId,
              },
            })))
        )
          return errorResponse(
            "A newer file needs review. Reload the matter.",
            409,
          );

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
      if (
        dateMismatch(source, input.date) &&
        (!input.correction || input.correction.length < 8)
      )
        return errorResponse(
          "The reported date differs. Explain the correction before continuing.",
          409,
        );
      if (!input.reconciled)
        return errorResponse(
          "Check each reported date against the notice first.",
          400,
        );
      if (!input.time && !input.allDay)
        return errorResponse(
          "Enter a verified time or explicitly confirm an all-day date.",
          400,
        );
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
      const target = same.find((d) => d.id === input.link);
      if (
        target?.eventTime &&
        (target.eventTime !== input.time || target.eventZone !== input.zone)
      )
        return errorResponse(
          "Existing time or zone differs. Review the existing hearing before linking.",
          409,
        );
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
          ? {
              familyPlan: input.plan,
              opposingParties: [
                ...new Set(
                  input.plan.parties
                    .filter((p) => p.role === "Opposing party")
                    .map((p) => p.name),
                ),
              ],
            }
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
        input.correction && "Correction · " + input.correction,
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
      if (
        input.remind &&
        !(await tx.task.count({
          where: {
            firmId,
            caseId,
            reminderFor: event.id,
            dueDate: new Date(input.remind),
            status: { not: "CANCELLED" },
          },
        }))
      )
        await tx.task.create({
          data: {
            firmId,
            caseId,
            reminderFor: event.id,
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
      await syncTasks(
        tx,
        input.plan,
        firmId,
        caseId,
        userId,
        record.responsibleAttorneyId,
      );
    }
    if (resolved)
      await tx.partyChange.deleteMany({
        where: { caseId, firmId, baseline: resolved },
      });
    if (decision)
      await tx.auditLog.create({
        data: {
          firmId,
          userId,
          actorName: ctx.role,
          action: "family.party.review",
          entity: "Case",
          entityId: caseId,
          entityLabel: record.caseNumber,
          details: decision,
        },
      });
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
              ? input.action === "confirm" && input.correction
                ? source + " · " + input.date + " · " + input.correction
                : source
              : undefined,
      },
    });
    return successResponse({ saved: true });
  });
}
