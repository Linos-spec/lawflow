import { dayBoundary } from "@/lib/workspace-date";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOrgFirmIds, unauthorizedResponse } from "@/lib/auth-guard";
import {
  successResponse,
  errorResponse,
  paginatedResponse,
} from "@/lib/api/response";
import { createBillingSchema } from "@/lib/validators/billing.schema";
import { createInvoice, InvoiceError } from "@/lib/invoicing";

export async function GET(request: NextRequest) {
  const ctx = await getOrgFirmIds();
  if (!ctx || !ctx.firmId) return unauthorizedResponse();

  const searchParams = request.nextUrl.searchParams;
  const day = dayBoundary(searchParams.get("day"));
  const page = parseInt(searchParams.get("page") || "1");
  const limit = parseInt(searchParams.get("limit") || "50");
  const paymentStatus = searchParams.get("paymentStatus") || "";

  const pastDue: import("@prisma/client").Prisma.BillingRecordWhereInput = {
    OR: [
      { paymentStatus: "OVERDUE" },
      {
        paymentStatus: { in: ["UNPAID", "OUTSTANDING", "PARTIAL"] },
        dueDate: { lt: day },
      },
    ],
  };
  if (searchParams.get("summary") === "1") {
    const firmId = ctx.firmId;
    const [unpaid, paid, overdue] = await prisma.$transaction([
      prisma.billingRecord.aggregate({
        where: {
          firmId,
          paymentStatus: {
            in: ["UNPAID", "OUTSTANDING", "OVERDUE", "PARTIAL"],
          },
        },
        _sum: { totalAmount: true, paidAmount: true },
      }),
      prisma.billingRecord.aggregate({
        where: { firmId, paymentStatus: { not: "VOID" } },
        _sum: { paidAmount: true },
      }),
      prisma.billingRecord.aggregate({
        where: {
          firmId,
          ...pastDue,
        },
        _sum: { totalAmount: true, paidAmount: true },
      }),
    ]);
    return successResponse({
      outstanding:
        unpaid._sum.totalAmount?.minus(unpaid._sum.paidAmount ?? 0) ?? 0,
      paid: paid._sum.paidAmount ?? 0,
      overdue:
        overdue._sum.totalAmount?.minus(overdue._sum.paidAmount ?? 0) ?? 0,
    });
  }
  const contains = searchParams.get("search")?.trim();
  const match = { contains, mode: "insensitive" as const };
  const where = {
    ...(contains && {
      OR: [
        { invoiceNumber: match },
        { client: { name: match } },
        { case: { title: match } },
        { case: { caseNumber: match } },
      ],
    }),
    firmId: ctx.firmId,
    ...(paymentStatus === "OVERDUE" && searchParams.has("day")
      ? { AND: [pastDue] }
      : paymentStatus && {
          paymentStatus: paymentStatus as
            "UNPAID" | "PARTIAL" | "PAID" | "OUTSTANDING" | "OVERDUE" | "VOID",
        }),
  };

  const [records, total] = await Promise.all([
    prisma.billingRecord.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * limit,
      take: limit,
      include: {
        client: { select: { id: true, name: true } },
        case: { select: { id: true, title: true, caseNumber: true } },
        lineItems: true,
      },
    }),
    prisma.billingRecord.count({ where }),
  ]);

  return paginatedResponse(records, total, page, limit);
}

export async function POST(request: NextRequest) {
  const ctx = await getOrgFirmIds();
  if (!ctx || !ctx.firmId) return unauthorizedResponse();

  try {
    const body = await request.json();
    const validated = createBillingSchema.parse(body);

    const record = await createInvoice({
      firmId: ctx.firmId,
      userId: ctx.userId,
      caseId: validated.caseId,
      dueDate: new Date(validated.dueDate),
      notes: validated.notes,
      manual: validated,
      requestId: request.headers.get("Idempotency-Key") || undefined,
    });
    return successResponse(record, 201);
  } catch (error) {
    if (error instanceof InvoiceError) return errorResponse(error.message, 409);
    if (error instanceof Error && error.name === "ZodError") {
      return errorResponse("Validation failed", 400);
    }
    console.error("Create billing record error:", error);
    return errorResponse("Internal server error", 500);
  }
}
