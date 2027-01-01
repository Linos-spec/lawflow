import { loadInvoiceForDelivery } from "@/lib/invoice-delivery";
import { z } from "zod";
import {
  getOrgFirmIds,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { errorResponse, successResponse } from "@/lib/api/response";
import { entitledOr402 } from "@/lib/entitlement";
import { can } from "@/lib/rbac";
import { invoicePdf } from "@/lib/invoice-pdf";
import {emailBlocked} from "@/lib/contact-safety";
import { invoiceCopy, resolveInvoiceCopy } from "@/lib/invoice-copy";
import { invoiceMessage } from "@/lib/invoice-email";
import { mailerConfigured, sendEmail } from "@/lib/mailer";

const address = z.string().trim().email().max(254);
const confirmation = z
  .object({
    copy: invoiceCopy.optional(),
    recipient: address,
    updatedAt: z.string().datetime(),
  })
  .strict();

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const ctx = await getOrgFirmIds();
  if (!ctx?.firmId) return unauthorizedResponse();
  const { firmId, userId } = ctx;
  const user = await prisma.user.findFirst({
    where: { id: userId, firmId },
    select: { role: true, name: true },
  });
  if (!user || !can(user.role, "billing.manage")) return forbiddenResponse();
  const block = await entitledOr402(firmId);
  if (block) return block;
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return errorResponse("Expected JSON", 415);
  const body = confirmation.safeParse(await req.json().catch(() => null));
  if (!body.success)
    return errorResponse("Confirm the saved client email and invoice first.");
  const { id } = await params;
  // Serialize dispatch reservations, without holding a DB transaction during SMTP.
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "BillingRecord" WHERE id = ${id} AND "firmId" = ${firmId} FOR UPDATE`;
    const inv = await loadInvoiceForDelivery(tx, firmId, id);
    if (!inv) return { error: "Invoice not found", status: 404 };
    if (inv.paymentStatus === "VOID")
      return { error: "A void invoice cannot be sent.", status: 409 };
    if(emailBlocked(inv.client))return {error:"Client email is restricted. Check safe contact preferences.",status:409};
    const to = address.safeParse(inv.client.email);
    if (!to.success)
      return {
        error: "Add a valid email to the client record first.",
        status: 422,
      };
    if (
      inv.case.clientId !== inv.clientId ||
      to.data !== body.data.recipient ||
      inv.updatedAt.toISOString() !== body.data.updatedAt
    )
      return {
        error: "Invoice or client changed. Reload and review before sending.",
        status: 409,
      };
    if (!mailerConfigured())
      return {
        error: "Outgoing email is not configured. Use Print / Save PDF.",
        status: 503,
      };
    const recent = await tx.auditLog.findFirst({
      where: {
        firmId,
        entity: "Invoice",
        entityId: id,
        OR: [
          {
            action: "invoice.email.pending",
            createdAt: { gte: new Date(Date.now() - 300000) },
          },
          {
            action: "invoice.email.accepted",
            createdAt: { gte: new Date(Date.now() - 60000) },
          },
        ],
      },
    });
    if (recent)
      return {
        error:
          "This invoice is being sent or was just sent. Check the audit log before resending.",
        status: 409,
      };
    const copy = body.data.copy ?? resolveInvoiceCopy(inv);
    if (!invoiceCopy.safeParse(copy).success)
      return {
        error: "Shorten the personalized email before sending.",
        status: 400,
      };
    const entry = await tx.auditLog.create({
      data: {
        firmId,
        userId,
        actorName: user.name,
        entity: "Invoice",
        entityId: id,
        entityLabel: inv.invoiceNumber,
        action: "invoice.email.pending",
      },
    });
    const reply = address.safeParse(inv.firm.email);
    return {
      entry,clientId:inv.client.id,clientUpdatedAt:inv.client.updatedAt,
      mail: {
        ...invoiceMessage(inv, copy),
        to: to.data,
        replyTo: reply.success ? reply.data : undefined,
      },
    };
  });
  if (!result.mail) return errorResponse(result.error, result.status);
  const { pdf, inlineLogo, ...message } = result.mail;
  const attachment = await invoicePdf(pdf).catch(() => null);
  const verified=await prisma.client.findFirst({where:{id:result.clientId,firmId,updatedAt:result.clientUpdatedAt,email:message.to},select:{preferredContactMethod:true,permitEmail:true,permitText:true,permitVoicemail:true}})
  if(!verified||emailBlocked(verified)){
    await prisma.auditLog.update({where:{id:result.entry.id},data:{action:"invoice.email.failed"}})
    return errorResponse("Contact changed. Reopen the invoice and verify the destination.",409)
  }
  const { delivered } = attachment
    ? await sendEmail({ ...message, attachments: [...inlineLogo, attachment] })
    : { delivered: false };
  const action = delivered ? "invoice.email.accepted" : "invoice.email.failed";
  await prisma.auditLog
    .update({ where: { id: result.entry.id }, data: { action } })
    .catch(() =>
      console.error(
        "Invoice email audit update failed",
        result.entry.id,
        action,
      ),
    );
  if (!attachment)
    return errorResponse("Could not create the PDF. No email was sent.", 500);
  if (!delivered)
    return errorResponse(
      "Email acceptance could not be confirmed. Check delivery before retrying.",
      502,
    );
  return successResponse({ accepted: true });
}
