import { validZone } from "@/lib/event-time";
import { dayBoundary } from "@/lib/workspace-date";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOrgFirmIds, unauthorizedResponse } from "@/lib/auth-guard";
import {
  successResponse,
  errorResponse,
  paginatedResponse,
} from "@/lib/api/response";
import { createDeadlineSchema } from "@/lib/validators/deadline.schema";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  const ctx = await getOrgFirmIds();
  if (!ctx || !ctx.firmId) return unauthorizedResponse();

  const searchParams = request.nextUrl.searchParams;
  const day = dayBoundary(searchParams.get("day"));
  if (searchParams.get("alerts") === "count") {
    const count = await prisma.deadline.count({
      where: {
        firmId: ctx.firmId,
        OR: [
          { status: "OVERDUE" },
          {
            status: "PENDING",
            dueDate: { lte: new Date(Date.now() + 14 * 86400000) },
          },
        ],
      },
    });
    return successResponse({ count });
  }
  if (searchParams.get("summary") === "1") {
    const counts = await prisma.deadline.groupBy({
      by: ["status"],
      where: { firmId: ctx.firmId },
      _count: true,
      orderBy: { status: "asc" },
    });
    const past = await prisma.deadline.count({
      where: { firmId: ctx.firmId, status: "PENDING", dueDate: { lt: day } },
    });
    const summary = Object.fromEntries(counts.map((c) => [c.status, c._count]));
    return successResponse({
      ...summary,
      PENDING: (summary.PENDING ?? 0) - past,
      OVERDUE: (summary.OVERDUE ?? 0) + past,
    });
  }
  const page = parseInt(searchParams.get("page") || "1");
  const limit = parseInt(searchParams.get("limit") || "50");
  const status = searchParams.get("status") || "";

  const query = searchParams.get("search")?.trim();
  const match = { contains: query, mode: "insensitive" as const };
  const where = {
    ...(query && {
      OR: [
        { title: match },
        { case: { title: match } },
        { case: { caseNumber: match } },
      ],
    }),
    firmId: ctx.firmId,
    ...(searchParams.has("day") && status === "OVERDUE"
      ? {
          AND: [
            {
              OR: [
                { status: "OVERDUE" as const },
                { status: "PENDING" as const, dueDate: { lt: day } },
              ],
            },
          ],
        }
      : searchParams.has("day") && status === "PENDING"
        ? { status: "PENDING" as const, dueDate: { gte: day } }
        : status && {
            status: status as "PENDING" | "COMPLETED" | "OVERDUE" | "CANCELLED",
          }),
  };

  const [deadlines, total] = await Promise.all([
    prisma.deadline.findMany({
      where,
      orderBy: [{ dueDate: "asc" }, { id: "asc" }],
      skip: (page - 1) * limit,
      take: limit,
      include: {
        case: { select: { id: true, title: true, caseNumber: true } },
      },
    }),
    prisma.deadline.count({ where }),
  ]);

  return paginatedResponse(deadlines, total, page, limit);
}

export async function POST(request: NextRequest) {
  const ctx = await getOrgFirmIds();
  if (!ctx || !ctx.firmId) return unauthorizedResponse();

  try {
    const body = await request.json();
    const validated = createDeadlineSchema.parse(body);

    if (validated.eventTime && !validZone(validated.eventZone))
      return errorResponse("Choose a valid time zone.", 400);
    const matter = await prisma.case.findFirst({
      where: { id: validated.caseId, firmId: ctx.firmId },
      select: { id: true },
    });
    if (!matter) return errorResponse("Matter not found", 404);
    const firmId = ctx.firmId;
    const deadline = await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        { caseType: string }[]
      >`SELECT "caseType" FROM "Case" WHERE id = ${validated.caseId} AND "firmId" = ${firmId} FOR UPDATE`;
      const start = new Date(validated.dueDate);
      start.setUTCHours(0, 0, 0, 0);
      if (
        rows[0]?.caseType === "FAMILY" &&
        body.distinct !== true &&
        (await tx.deadline.count({
          where: {
            caseId: validated.caseId,
            firmId,
            status: { not: "CANCELLED" },
            dueDate: { gte: start, lt: new Date(+start + 86400000) },
          },
        }))
      )
        return null;
      return tx.deadline.create({
        data: {
          eventTime: validated.eventTime,
          eventZone: validated.eventTime ? validated.eventZone : undefined,
          eventLocation: validated.eventLocation,
          eventJudge: validated.eventJudge,
          eventSource: validated.eventSource,
          eventOwnerId: ctx.userId,
          title: validated.title,
          dueDate: new Date(validated.dueDate),
          caseId: validated.caseId,
          deadlineType: validated.deadlineType,
          priority: validated.priority,
          description: validated.description || null,
          notes: validated.notes || null,
          firmId,
        },
        include: {
          case: { select: { id: true, title: true, caseNumber: true } },
        },
      });
    });
    if (!deadline)
      return errorResponse(
        "An event exists that day. Confirm this is a separate event.",
        409,
      );
    await logAudit({
      firmId: ctx.firmId,
      userId: ctx.userId,
      action: "deadline.create",
      entity: "Deadline",
      entityId: deadline.id,
      entityLabel: deadline.title,
      details: deadline.case ? `on ${deadline.case.caseNumber}` : undefined,
    });
    return successResponse(deadline, 201);
  } catch (error) {
    if (error instanceof Error && error.name === "ZodError") {
      return errorResponse("Validation failed", 400);
    }
    console.error("Create deadline error:", error);
    return errorResponse("Internal server error", 500);
  }
}
