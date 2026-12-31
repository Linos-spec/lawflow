import { Prisma } from "@prisma/client";
import { firmEmailFields } from "@/lib/invoice-copy";
import { z } from "zod";
import {
  getAuthSession,
  unauthorizedResponse,
  forbiddenResponse,
} from "@/lib/auth-guard";
import { errorResponse } from "@/lib/api/response";
import { previewResponse, sendTestCopy } from "@/lib/invoice-preview";
import { normalizeInvoiceLogo } from "@/lib/invoice-logo";
import { invoiceMessage } from "@/lib/invoice-email";
import { invoicePdf } from "@/lib/invoice-pdf";
import { mailerConfigured } from "@/lib/mailer";

export const runtime = "nodejs";

const branding = z
  .object({
    name: z.string().trim().min(1).max(200),
    email: z.string().trim().email().max(254).or(z.literal("")),
    phone: z.string().trim().max(100),
    address: z.string().trim().max(500),
    website: z.string().trim().max(500),
    ...firmEmailFields,
    paymentInstructions: z.string().trim().max(1000),
    invoiceLogo: z
      .string()
      .max(2800000)
      .regex(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/)
      .or(z.literal("")),
  })
  .strict();
const requestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("preview"), branding }).strict(),
  z
    .object({
      action: z.literal("send"),
      branding,
      confirmAccount: z.string().email(),
    })
    .strict(),
]);

// No client lookup, invoice counter or billing writes for previews or tests.
async function sample(firm: z.infer<typeof branding>) {
  const decimal = (value: number) => new Prisma.Decimal(value);
  const issueDate = new Date(new Date().toISOString().slice(0, 10));
  const message = invoiceMessage({
    firm,
    client: { name: "Jordan Ellis (sample only — no payment required)" },
    invoiceNumber: "TEST-1042",
    issueDate,
    dueDate: new Date(issueDate.getTime() + 14 * 86400000),
    totalAmount: decimal(625),
    paidAmount: decimal(125),
    lineItems: [
      {
        description: "Initial consultation",
        quantity: decimal(1),
        rate: decimal(250),
        amount: decimal(250),
      },
      {
        description: "Agreement review",
        quantity: decimal(1.5),
        rate: decimal(250),
        amount: decimal(375),
      },
    ],
  });
  return {
    ...message,
    subject: "[TEST] " + message.subject + " — No payment required",
    file: await invoicePdf(message.pdf),
  };
}

export async function POST(req: Request) {
  const session = await getAuthSession();
  if (!session?.user.firmId) return unauthorizedResponse();
  const { id: userId, firmId, email, role, name } = session.user;
  if (role !== "ADMIN") return forbiddenResponse();
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return errorResponse("Expected JSON", 415);
  if (Number(req.headers.get("content-length")) > 3000000)
    return errorResponse("Choose a smaller logo.", 413);
  const input = requestSchema.safeParse(await req.json().catch(() => null));
  if (!input.success)
    return errorResponse(
      "Check the firm name, email, logo and length of your contact details.",
    );
  const { branding: firm } = input.data;
  if (input.data.action === "send") {
    if (!email || email !== input.data.confirmAccount)
      return errorResponse(
        "Account email changed. Refresh your settings first.",
        409,
      );
    if (!mailerConfigured())
      return errorResponse("Outgoing mail is not configured.", 503);
  }
  if (firm.invoiceLogo) {
    try {
      firm.invoiceLogo = await normalizeInvoiceLogo(firm.invoiceLogo);
    } catch {
      return errorResponse(
        "Choose a valid PNG or JPEG up to 2 MB and 16 megapixels.",
      );
    }
  }
  const message = await sample(firm).catch(() => null);
  if (!message)
    return errorResponse(
      "Could not prepare the sample invoice. Check your details and try again.",
      500,
    );
  if (input.data.action === "preview") return previewResponse(message);
  return sendTestCopy(
    message,
    { firmId, userId, name, email },
    { entity: "Firm", entityId: firmId },
    firm.email,
  );
}
