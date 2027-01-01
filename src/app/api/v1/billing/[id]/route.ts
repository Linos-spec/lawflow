import {contactSelect} from "@/lib/contact-safety";
import { resolveInvoiceCopy } from "@/lib/invoice-copy";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { can } from "@/lib/rbac";
import { forbiddenResponse, getOrgFirmIds, unauthorizedResponse } from "@/lib/auth-guard";
import { successResponse, errorResponse } from "@/lib/api/response";
import { logAudit } from "@/lib/audit";

export const runtime = "nodejs";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getOrgFirmIds();
  if (!ctx || !ctx.firmId) return unauthorizedResponse();
  const { id } = await params;
  const record = await prisma.billingRecord.findFirst({
    where: { id, firmId: ctx.firmId },
    include: {
      firm: { select: { name: true, invoiceEmailSubject: true, invoiceEmailMessage: true } },
      lineItems: { orderBy: { id: "asc" } },
      client: { select: { ...contactSelect,id: true, name: true, email: true, address: true, company: true } },
      case: { select: { id: true, title: true, caseNumber: true } },
    },
  });
  if (!record) return errorResponse("Invoice not found", 404);
  const { firm, ...invoice } = record;
  return successResponse({
    ...invoice,
    emailDefaults: can(ctx.role, "billing.manage") ? resolveInvoiceCopy({ ...invoice, firm }) : undefined,
  });
}

/** Update invoice status (e.g. mark sent / paid). */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getOrgFirmIds();
  if (!ctx || !ctx.firmId) return unauthorizedResponse();
  const { id } = await params;

  if (!can(ctx.role, "billing.manage")) return forbiddenResponse();
  const existing = await prisma.billingRecord.findFirst({ where: { id, firmId: ctx.firmId }, select: { id: true, invoiceNumber: true, totalAmount: true, paymentStatus: true, updatedAt: true } });
  if (!existing) return errorResponse("Invoice not found", 404);

  if (existing.paymentStatus === "VOID") return errorResponse("Void invoices cannot be changed", 409);
  const body = await request.json().catch(() => ({}));
  const status = body.paymentStatus as string | undefined;
  const allowed = ["UNPAID", "PARTIAL", "PAID", "OUTSTANDING", "OVERDUE", "VOID"];
  if (!status || !allowed.includes(status)) return errorResponse("Invalid status", 400);

  const data: { paymentStatus: string; paidAmount?: number } = { paymentStatus: status };
  if (status === "PAID") data.paidAmount = Number(existing.totalAmount);
  if (status === "UNPAID") data.paidAmount = 0;

  const [updated] = await prisma.billingRecord.updateManyAndReturn({
    where: { id, firmId: ctx.firmId, updatedAt: existing.updatedAt },
    data: data as never,
  });
  if (!updated) return errorResponse("Invoice changed. Refresh and try again.", 409);
  await logAudit({ firmId: ctx.firmId, userId: ctx.userId, action: "invoice.update", entity: "Invoice", entityId: id, entityLabel: existing.invoiceNumber, details: `Status → ${status.toLowerCase()}` });
  return successResponse(updated);
}
