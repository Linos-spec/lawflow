import { prisma } from "@/lib/prisma";
import { errorResponse, successResponse } from "@/lib/api/response";
import type { invoiceMessage } from "@/lib/invoice-email";
import type { invoicePdf } from "@/lib/invoice-pdf";
import { sendEmail } from "@/lib/mailer";

type Prepared = ReturnType<typeof invoiceMessage> & {
  file: Awaited<ReturnType<typeof invoicePdf>>;
};
async function renderPages(content: Buffer) {
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: new Uint8Array(content) });
  try {
    const result = await parser.getScreenshot({
      desiredWidth: 1150,
      imageDataUrl: true,
      imageBuffer: false,
    });
    return result.pages.map((p) => p.dataUrl);
  } finally {
    await parser.destroy();
  }
}

export async function previewResponse(message: Prepared, version?: string) {
  const { subject, html, file } = message;
  const pages = await renderPages(file.content).catch(() => []);
  const res = successResponse({
    subject,
    version,
    html: html.replace(
      'src="cid:invoice-logo@linoscore.com"',
      () => 'src="' + message.pdf.logo + '"',
    ),
    pages,
    pdf: file.content.toString("base64"),
    filename: file.filename,
  });
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

export async function sendTestCopy(
  message: Prepared,
  {
    firmId,
    userId,
    name,
    email,
  }: { firmId: string; userId: string; name?: string | null; email: string },
  target: {
    entity: "Firm" | "Invoice";
    entityId: string;
    entityLabel?: string;
  },
  replyTo?: string | null,
) {
  const { subject, html, text, inlineLogo, file } = message;
  // Reserve one send per user and target across tabs and web instances.
  const reservation = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const recent = await tx.auditLog.findFirst({
      where: {
        firmId,
        userId,
        entity: target.entity,
        entityId: target.entityId,
        action: { in: ["invoice.test.pending", "invoice.test.accepted"] },
        createdAt: { gte: new Date(Date.now() - 60000) },
      },
    });
    if (recent) return null;
    return tx.auditLog.create({
      data: {
        firmId,
        userId,
        actorName: name || email,
        ...target,
        category: "config",
        action: "invoice.test.pending",
      },
    });
  });
  if (!reservation)
    return errorResponse(
      "A test was just requested. Wait a minute before resending.",
      429,
    );
  const { delivered } = await sendEmail({
    to: email,
    subject,
    html,
    text,
    replyTo: replyTo || undefined,
    attachments: [...inlineLogo, file],
  });
  await prisma.auditLog
    .update({
      where: { id: reservation.id },
      data: {
        action: delivered ? "invoice.test.accepted" : "invoice.test.failed",
      },
    })
    .catch(() =>
      console.error("Test invoice audit update failed", reservation.id),
    );
  if (!delivered)
    return errorResponse(
      "Email acceptance could not be confirmed. Check your inbox before retrying.",
      502,
    );
  return successResponse({ accepted: true });
}
