import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOrgFirmIds, unauthorizedResponse, forbiddenResponse } from "@/lib/auth-guard";
import { successResponse, errorResponse } from "@/lib/api/response";
import { logAudit } from "@/lib/audit";
import { normalizeInvoiceLogo } from "@/lib/invoice-logo";
import { firmEmailFields } from "@/lib/invoice-copy";
import { z } from "zod";

export const runtime = "nodejs";

/** Current firm settings — available to any authenticated firm member. */
export async function GET() {
  const ctx = await getOrgFirmIds();
  if (!ctx || !ctx.firmId) return unauthorizedResponse();

  const firm = await prisma.firm.findFirst({
    where: { id: ctx.firmId },
    select: { id: true, name: true, email: true, phone: true, website: true, address: true, invoiceLogo: true, paymentInstructions: true, invoiceEmailSubject: true, invoiceEmailMessage: true, calendlyUrl: true, calendlyName: true, calendlyToken: true, aiModeEnabled: true, aiAutoCreateMatter: true, aiAutoGenerateTasks: true, aiAutoEngagementLetter: true,
      deliveryConnected: true, deliveryApiEmail: true, deliveryPickupLine1: true, deliveryPickupLine2: true, deliveryPickupCity: true, deliveryPickupState: true, deliveryPickupPostal: true },
  });
  if (!firm) return errorResponse("Firm not found", 404);
  // Never expose the Calendly token — surface only whether an account is connected.
  const { calendlyToken, ...safe } = firm;
  return successResponse({ ...safe, calendlyConnected: !!calendlyToken });
}

const updateSchema = z.object({
  invoiceLogo: z.string().max(2800000).regex(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/).nullable().optional(),
  ...firmEmailFields,
  paymentInstructions: z.string().trim().max(1000).nullable().optional(),
  aiModeEnabled: z.boolean().optional(),
  aiAutoCreateMatter: z.boolean().optional(),
  aiAutoGenerateTasks: z.boolean().optional(),
  aiAutoEngagementLetter: z.boolean().optional(),
  name: z.string().min(1).optional(),
  email: z.string().email().nullable().optional(),
  phone: z.string().nullable().optional(),
  website: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  // Calendly link: accept a bare or full URL; empty string clears it. Must be a
  // calendly.com link so we never post an arbitrary URL to clients.
  calendlyUrl: z
    .string()
    .trim()
    .transform((s) => (s === "" ? null : s.startsWith("http") ? s : `https://${s}`))
    .refine((s) => s === null || /^https:\/\/([a-z0-9-]+\.)?calendly\.com\//i.test(s), "Enter a valid Calendly link (calendly.com/…)")
    .nullable()
    .optional(),
});

/** Update firm settings — admin only (e.g. enabling AI Employee mode). */
export async function PATCH(request: NextRequest) {
  const ctx = await getOrgFirmIds();
  if (!ctx || !ctx.firmId) return unauthorizedResponse();
  if (ctx.role !== "ADMIN") return forbiddenResponse();

  try {
    const input = updateSchema.parse(await request.json());
    if (input.invoiceLogo) {
      try {
        input.invoiceLogo = await normalizeInvoiceLogo(input.invoiceLogo);
      } catch {
        return errorResponse("Choose a valid PNG or JPEG up to 2 MB and 16 megapixels.", 400);
      }
    }
    const firm = await prisma.firm.update({
      where: { id: ctx.firmId },
      data: input,
      select: { id: true, name: true, aiModeEnabled: true, aiAutoCreateMatter: true, aiAutoGenerateTasks: true, aiAutoEngagementLetter: true },
    });
    await logAudit({ firmId: ctx.firmId, userId: ctx.userId, action: "firm.update", category: "config", entity: "Firm", entityId: ctx.firmId, entityLabel: firm.name, details: `Firm settings updated: ${Object.keys(input).join(", ")}` });
    return successResponse(firm);
  } catch (error) {
    if (error instanceof Error && error.name === "ZodError") return errorResponse("Validation failed", 400);
    return errorResponse("Failed to update firm", 500);
  }
}
