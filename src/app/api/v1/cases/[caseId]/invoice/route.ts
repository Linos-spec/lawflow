import { NextRequest } from "next/server";
import { createInvoice, InvoiceError } from "@/lib/invoicing";
import { getOrgFirmIds, unauthorizedResponse } from "@/lib/auth-guard";
import { successResponse, errorResponse } from "@/lib/api/response";
import { z } from "zod";

export const runtime = "nodejs";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ caseId: string }> },
) {
  const ctx = await getOrgFirmIds();
  if (!ctx || !ctx.firmId) return unauthorizedResponse();
  const { caseId } = await params;
  const raw = await req.text();
  let input: unknown;
  try {
    input = raw ? JSON.parse(raw) : {};
  } catch {
    return errorResponse("Invalid invoice details", 400);
  }
  const body = z
    .object({
      dueInDays: z.number().int().min(0).max(365).default(30),
      note: z.string().optional(),
    })
    .safeParse(input);
  if (!body.success) return errorResponse("Invalid invoice details", 400);
  try {
    const invoice = await createInvoice({
      firmId: ctx.firmId,
      userId: ctx.userId,
      caseId,
      requestId: req.headers.get("Idempotency-Key") || undefined,
      notes: body.data.note?.trim(),
      dueDate: new Date(Date.now() + body.data.dueInDays * 86400000),
    });
    return successResponse(
      {
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        totalAmount: Number(invoice.totalAmount),
        entries: invoice.lineItems.length,
      },
      201,
    );
  } catch (error) {
    if (error instanceof InvoiceError) return errorResponse(error.message, 409);
    throw error;
  }
}
