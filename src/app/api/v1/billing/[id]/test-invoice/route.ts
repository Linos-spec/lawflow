import { z } from "zod";
import {
  getAuthSession,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/auth-guard";
import { errorResponse } from "@/lib/api/response";
import { entitledOr402 } from "@/lib/entitlement";
import { can } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { loadInvoiceForDelivery } from "@/lib/invoice-delivery";
import { invoiceCopy, resolveInvoiceCopy } from "@/lib/invoice-copy";
import { invoiceMessage } from "@/lib/invoice-email";
import { invoicePdf } from "@/lib/invoice-pdf";
import { previewResponse, sendTestCopy } from "@/lib/invoice-preview";
import { mailerConfigured } from "@/lib/mailer";

export const runtime = "nodejs";

const updatedAt = z.string().datetime();
const address = z.string().trim().email().max(254);
const schema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("preview"),
      copy: invoiceCopy.optional(),
      updatedAt,
    })
    .strict(),
  z
    .object({
      action: z.literal("send"),
      updatedAt,
      copy: invoiceCopy.optional(),
      confirmAccount: address,
      version: z.string().max(120).optional(),
    })
    .strict(),
]);

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getAuthSession();
  if (!session?.user.firmId) return unauthorizedResponse();
  const { id: userId, firmId, role, email, name } = session.user;
  if (!can(role, "billing.manage")) return forbiddenResponse();
  const block = await entitledOr402(firmId);
  if (block) return block;
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return errorResponse("Expected JSON", 415);
  const body = schema.safeParse(await req.json().catch(() => null));
  if (!body.success)
    return errorResponse("Check the invoice and your account email.");
  const { id } = await params;
  const inv = await loadInvoiceForDelivery(prisma, firmId, id);
  if (!inv) return errorResponse("Invoice not found", 404);
  if (inv.paymentStatus === "VOID")
    return errorResponse("Void invoices cannot be emailed.", 409);
  const input = body.data;
  const version = [inv.updatedAt, inv.client.updatedAt, inv.firm.updatedAt]
    .map((d) => d.toISOString())
    .join("/");
  if (
    inv.case.clientId !== inv.clientId ||
    inv.updatedAt.toISOString() !== input.updatedAt ||
    (input.action === "send" &&
      input.version !== undefined &&
      input.version !== version)
  )
    return errorResponse(
      "The invoice, client or firm details changed. Reload and review again.",
      409,
    );
  if (input.action === "send") {
    if (!email || email !== input.confirmAccount)
      return errorResponse(
        "Your account email changed. Refresh and try again.",
        409,
      );
    if (email.toLowerCase() === inv.client.email?.trim().toLowerCase())
      return errorResponse(
        "Your account email matches the client address. Use Preview Invoice instead.",
        409,
      );
    if (!mailerConfigured())
      return errorResponse("Outgoing email is not configured.", 503);
  }
  const copy = input.copy ?? resolveInvoiceCopy(inv);
  if (!invoiceCopy.safeParse(copy).success)
    return errorResponse("Shorten the personalized email before sending.");
  const message = invoiceMessage(inv, copy);
  const file = await invoicePdf(message.pdf).catch(() => null);
  if (!file)
    return errorResponse("Could not prepare this PDF. No email was sent.", 500);
  if (input.action === "preview")
    return previewResponse({ ...message, file }, version);
  const reply = address.safeParse(inv.firm.email);
  // Mark only the test envelope and cover message. Keep the attachment identical
  // in content to the PDF the client will receive.
  const notice =
    "Internal test copy only. This email was not sent to the client.";
  return sendTestCopy(
    {
      ...message,
      file,
      subject: "[TEST] " + message.subject + " — Internal review",
      html: "<p><strong>" + notice + "</strong></p>" + message.html,
      text: notice + "\n\n" + message.text,
    },
    { firmId, userId, name, email },
    { entity: "Invoice", entityId: id, entityLabel: inv.invoiceNumber },
    reply.success ? reply.data : undefined,
  );
}
