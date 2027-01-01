import {matterScreen, reviewFor} from "@/lib/matter-screen";
import {can} from "@/lib/rbac";
import { allocateCaseNumber } from "@/lib/case-number";
import { validFirmLinks } from "@/lib/firm-links";
import {builtInWorkflowFor,instantiateWorkflow} from "@/lib/workflow";
import {initialPlan} from "@/lib/family-plan";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOrgFirmIds, unauthorizedResponse } from "@/lib/auth-guard";
import { entitledOr402 } from "@/lib/entitlement";
import { successResponse, errorResponse, paginatedResponse } from "@/lib/api/response";
import { createCaseSchema, normalizeCaseInput } from "@/lib/validators/case.schema";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  const ctx = await getOrgFirmIds();
  if (!ctx || !ctx.firmId) return unauthorizedResponse();

  const searchParams = request.nextUrl.searchParams;
  if (searchParams.get("options") === "1") {
    return successResponse(await prisma.case.findMany({
      where: { firmId: ctx.firmId },
      select: { id: true, title: true, clientId: true, caseNumber: true },
      orderBy: { title: "asc" },
    }));
  }
  const page = parseInt(searchParams.get("page") || "1");
  const limit = parseInt(searchParams.get("limit") || "50");
  const search = searchParams.get("search") || "";
  const status = searchParams.get("status") || "";

  const sort = searchParams.get("sort");
  const dir = searchParams.get("dir") === "asc" ? "asc" as const : "desc" as const;
  const order = sort === "title" ? {title:dir} : sort === "updatedAt" ? {updatedAt:dir} : {createdAt:"desc" as const};
  const where = {
    firmId: ctx.firmId,
    ...(search && {
      OR: [
        { title: { contains: search, mode: "insensitive" as const } },
        { caseNumber: { contains: search, mode: "insensitive" as const } },
        { client: { name: { contains: search, mode: "insensitive" as const } } },
      ],
    }),
    ...(status && { status: status as "OPEN" | "ACTIVE" | "ON_HOLD" | "PENDING" | "CLOSED" | "ARCHIVED" }),
  };

  const [cases, total] = await Promise.all([
    prisma.case.findMany({
      where,
      orderBy: [order,{id:"asc"}],
      skip: (page - 1) * limit,
      take: limit,
      include: {
        client: { select: { id: true, name: true } },
        responsibleAttorney: { select: { id: true, name: true } },
        // Soonest still-open deadline → "Next deadline" column.
        deadlines: {
          where: { status: { in: ["PENDING", "OVERDUE"] } },
          orderBy: { dueDate: "asc" },
          take: 1,
          select: { dueDate: true, title: true, status: true },
        },
        _count: { select: { deadlines: true, billingRecords: true } },
      },
    }),
    prisma.case.count({ where }),
  ]);

  return paginatedResponse(cases, total, page, limit);
}

export async function POST(request: NextRequest) {
  const ctx = await getOrgFirmIds();
  if (!ctx || !ctx.firmId) return unauthorizedResponse();
  const _billBlock = await entitledOr402(ctx.firmId); if (_billBlock) return _billBlock;

  try {
    const body = await request.json();
    const validated = createCaseSchema.parse(body);

  if (!(await validFirmLinks(ctx.firmId, validated))) return errorResponse("Select a client or team member from this firm.", 400);
    // Use the firm's internal number if provided; otherwise auto-generate.
    const override = validated.caseNumber?.trim();
    const firmId=ctx.firmId;
    const newCase=await prisma.$transaction(async tx=>{
    const check=await matterScreen(tx,firmId,validated);
    const decision=reviewFor(check,can(ctx.role,"conflict.review"),body.review);
    if(!decision)return null;
    const caseNumber=override||await allocateCaseNumber(tx,firmId,"manual");
    const created=await tx.case.create({
      data: { ...normalizeCaseInput(validated), familyPlan:validated.caseType==="FAMILY"?initialPlan(validated.matterSubtype):undefined, caseNumber, firmId },
      include: {
        client: { select: { id: true, name: true } },
      },
    });
    if(created.caseType==="FAMILY")await instantiateWorkflow({firmId,caseId:created.id,steps:builtInWorkflowFor("FAMILY",created.matterSubtype)!,defaultAssigneeId:created.responsibleAttorneyId||ctx.userId},tx)
    await tx.auditLog.create({data:{firmId,userId:ctx.userId,actorName:ctx.role,action:"case.screen",entity:"Case",entityId:created.id,entityLabel:caseNumber,details:decision}});
    return created
    });
    if(!newCase)return errorResponse("Run the conflict check again. An administrator or partner must resolve any matches before opening this case.",409);
    await logAudit({ firmId: ctx.firmId, userId: ctx.userId, action: "case.create", entity: "Case", entityId: newCase.id, entityLabel: `${newCase.caseNumber} · ${newCase.title}` });
    return successResponse(newCase, 201);
  } catch (error) {
    if (error instanceof Error && error.name === "ZodError") {
      return errorResponse("Validation failed", 400);
    }
    if(error && typeof error==="object" && "code" in error && error.code==="P2002")return errorResponse("That case number is already in use.",409);
    console.error("Create case error:", error);
    return errorResponse("Internal server error", 500);
  }
}
