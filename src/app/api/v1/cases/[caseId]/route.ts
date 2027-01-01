import {createHash} from "node:crypto";
import {planSchema,withOpponents,initialPlan} from "@/lib/family-plan";
import { validFirmLinks } from "@/lib/firm-links";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOrgFirmIds, unauthorizedResponse } from "@/lib/auth-guard";
import { successResponse, errorResponse } from "@/lib/api/response";
import { logAudit } from "@/lib/audit";
import { can } from "@/lib/rbac";
import { updateCaseSchema, normalizeCaseInput } from "@/lib/validators/case.schema";

/** Update matter fields (assignment, status, details). */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ caseId: string }> }
) {
  const ctx = await getOrgFirmIds();
  if (!ctx || !ctx.firmId) return unauthorizedResponse();
  const { caseId } = await params;

  const existing = await prisma.case.findFirst({ where: { id: caseId, firmId: ctx.firmId }, select: { id: true, title: true, caseNumber: true, responsibleAttorneyId: true } });
  if (!existing) return errorResponse("Case not found", 404);

  let input;
  try { input = updateCaseSchema.parse(await request.json()); }
  catch { return errorResponse("Validation failed", 400); }

  if (!(await validFirmLinks(ctx.firmId, input))) return errorResponse("Select a client or team member from this firm.", 400);
  if(input.clientId!==undefined||input.opposingParties!==undefined){
    const record=await prisma.case.findFirstOrThrow({where:{id:caseId,firmId:ctx.firmId}});
    if((input.clientId!==undefined&&input.clientId!==record.clientId)||(input.opposingParties&&JSON.stringify(input.opposingParties)!==JSON.stringify(record.opposingParties))){
      if(record.caseType==="FAMILY")return errorResponse("Use People and documents to update family parties with conflict review.",409)
      const {matterScreen}=await import("@/lib/matter-screen");
      const check=await matterScreen(prisma,ctx.firmId,{caseId,clientId:input.clientId??record.clientId,opposingParties:input.opposingParties??record.opposingParties});
      if(check.status!=="CLEAR")return errorResponse("Party changes require a new conflict review through intake.",409)
    }
  }
  const updated = await prisma.case.update({ where: { id: caseId }, data: normalizeCaseInput(input) });

  // Audit assignment changes specifically (matters for malpractice accountability).
  if (input.responsibleAttorneyId !== undefined && input.responsibleAttorneyId !== existing.responsibleAttorneyId) {
    const who = input.responsibleAttorneyId
      ? (await prisma.user.findFirst({ where: { id: input.responsibleAttorneyId, firmId: ctx.firmId }, select: { name: true } }))?.name || "someone"
      : "Unassigned";
    await logAudit({ firmId: ctx.firmId, userId: ctx.userId, action: "case.assign", category: "config", entity: "Case", entityId: caseId, entityLabel: `${existing.caseNumber} · ${existing.title}`, details: `Responsible attorney → ${who}` });
  }
  return successResponse(updated);
}

/** Delete a matter and its dependent records (deadlines, docs, tasks, etc. cascade). */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ caseId: string }> }
) {
  const ctx = await getOrgFirmIds();
  if (!ctx || !ctx.firmId) return unauthorizedResponse();
  if (!can(ctx.role, "matter.delete")) return errorResponse("Only an admin or partner can delete a matter.", 403);
  const { caseId } = await params;

  const existing = await prisma.case.findFirst({ where: { id: caseId, firmId: ctx.firmId }, select: { id: true, title: true, caseNumber: true } });
  if (!existing) return errorResponse("Case not found", 404);

  await prisma.case.delete({ where: { id: caseId } });
  await logAudit({ firmId: ctx.firmId, userId: ctx.userId, action: "case.delete", entity: "Case", entityId: caseId, entityLabel: `${existing.caseNumber} · ${existing.title}` });
  return successResponse({ deleted: true });
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ caseId: string }> }
) {
  const ctx = await getOrgFirmIds();
  if (!ctx || !ctx.firmId) return unauthorizedResponse();

  const { caseId } = await params;

  const caseRecord = await prisma.case.findFirst({
    where: { id: caseId, firmId: ctx.firmId },
    include: {
      firm:{select:{portalEnabled:true,name:true}},portalMessages:{where:{firmId:ctx.firmId},select:{id:true,createdAt:true,sender:true,body:true},orderBy:{createdAt:"desc"}},
      client: true,
      deadlines: { orderBy: { dueDate: "asc" } },
      billingRecords: {
        orderBy: { createdAt: "desc" },
        include: { lineItems: true },
      },
    },
  });

  if (!caseRecord) {
    return errorResponse("Case not found", 404);
  }

  const {firm,portalPinHash,portalToken,...result}=caseRecord
  const parsed=planSchema.safeParse(result.familyPlan)
 const before=withOpponents(parsed.success?parsed.data:initialPlan(result.matterSubtype),result.opposingParties)
 const pendingChanges=can(ctx.role,"conflict.review")&&result.caseType==="FAMILY"?(await prisma.partyChange.findMany({where:{firmId:ctx.firmId,caseId},orderBy:{createdAt:"asc"}})).map(q=>{
 const proposed=planSchema.shape.parties.parse(q.proposed)
 const stale=createHash("sha256").update(JSON.stringify([before.parties,proposed])).digest("hex")!==q.baseline
 return {id:q.id,createdAt:q.createdAt,requestedBy:q.requestedBy,proposed,stale}
 }):[]
  return successResponse({...result,pendingChanges,firmName:firm.name,portalActive:!!(firm.portalEnabled&&result.portalEnabled&&portalToken&&(!result.portalExpiresAt||result.portalExpiresAt>new Date())),hasPortalPin:!!portalPinHash});
}
