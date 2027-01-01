import {can} from "@/lib/rbac";
import {reported} from "@/lib/family-plan";
import { dayBoundary } from "@/lib/workspace-date";
import { prisma } from "@/lib/prisma";
import { getOrgFirmIds, unauthorizedResponse } from "@/lib/auth-guard";
import { successResponse } from "@/lib/api/response";

export async function GET(request: Request) {
  const ctx = await getOrgFirmIds();
  if (!ctx?.firmId) return unauthorizedResponse();
  const firmId = ctx.firmId;
  const day = dayBoundary(new URL(request.url).searchParams.get("day"));
  const [
    hearingReviews,
    statuses,
    recent,
    late,
    upcoming,
    pending,
    overdue,
    unpaid,
    overdueInvoices,
    signatures,
  ] = await prisma.$transaction([
    prisma.case.findMany({where:{firmId,hearingReview:{not:null},caseType:"FAMILY"},select:{id:true,title:true,hearingOwnerId:true,hearingOwners:true,hearingReview:true},orderBy:{createdAt:"asc"}}),
    prisma.case.groupBy({
      by: ["status"],
      where: { firmId },
      _count: true,
      orderBy: { status: "asc" },
    }),
    prisma.case.findMany({
      where: { firmId },
      orderBy: { updatedAt: "desc" },
      take: 5,
      select: {
        id: true,
        title: true,
        caseNumber: true,
        status: true,
        client: { select: { name: true } },
      },
    }),
    prisma.deadline.findMany({
      where: {
        firmId,
        OR: [
          { status: "OVERDUE" },
          { status: "PENDING", dueDate: { lt: day } },
        ],
      },
      orderBy: { dueDate: "asc" },
      take: 5,
      select: {
        id: true,
        dueDate: true,
        title: true,
        priority: true,
        status: true,
        case: { select: { id: true, title: true, caseNumber: true } },
      },
    }),
    prisma.deadline.findMany({
      where: { firmId, status: "PENDING", dueDate: { gte: day } },
      orderBy: { dueDate: "asc" },
      take: 5,
      select: {
        id: true,
        dueDate: true,
        title: true,
        priority: true,
        status: true,
        case: { select: { id: true, title: true, caseNumber: true } },
      },
    }),
    prisma.deadline.count({
      where: { firmId, status: "PENDING", dueDate: { gte: day } },
    }),
    prisma.deadline.count({
      where: {
        firmId,
        OR: [
          { status: "OVERDUE" },
          { status: "PENDING", dueDate: { lt: day } },
        ],
      },
    }),
    prisma.billingRecord.aggregate({
      where: {
        firmId,
        paymentStatus: { in: ["PARTIAL", "OVERDUE", "OUTSTANDING", "UNPAID"] },
      },
      _sum: { totalAmount: true, paidAmount: true },
      _count: true,
    }),
    prisma.billingRecord.count({ where: { firmId, paymentStatus: "OVERDUE" } }),
    prisma.document.count({ where: { firmId, signatureStatus: "PENDING" } }),
  ]);
  const pendingChanges=can(ctx.role,"conflict.review")?await prisma.partyChange.findMany({where:{firmId,matter:{firmId}},select:{id:true,caseId:true,matter:{select:{caseNumber:true}}},orderBy:{createdAt:"asc"}}):[]
  return successResponse({pendingChanges,
    hearingReviews:hearingReviews.map(r=>({id:r.id,title:r.title,count:reported(r.hearingReview).length,mine:r.hearingOwnerId===ctx.userId||r.hearingOwners.includes(ctx.userId)})),
    statuses,
    recent,
    deadlines: [...late.map((d) => ({ ...d, status: "OVERDUE" })), ...upcoming],
    signatures,
    overdueInvoices,
    pending,
    overdue,
    unpaid: unpaid._count,
    outstanding:
      unpaid._sum.totalAmount?.minus(unpaid._sum.paidAmount ?? 0).toNumber() ??
      0,
  });
}
