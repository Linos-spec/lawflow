import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { successResponse, errorResponse } from "@/lib/api/response";
import { POLICY_VERSION } from "@/lib/policies";
import { notifyRequest } from "@/lib/request-notifications";

export const runtime = "nodejs";

/**
 * Public: a prospect requests access (gated signup). Creates a PENDING
 * AccessRequest and notifies the platform operator by email. Always confirms
 * receipt (no enumeration of existing customers).
 */
export async function POST(req: NextRequest) {
  let body: {
    name?: string;
    email?: string;
    firmName?: string;
    phone?: string;
    message?: string;
    policyVersion?: string;
    acceptedTerms?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return errorResponse("Invalid request", 400);
  }

  const name = (body.name || "").trim();
  const email = (body.email || "").trim().toLowerCase();
  const firmName = (body.firmName || "").trim();
  const phone = (body.phone || "").trim() || null;
  const message = (body.message || "").trim().slice(0, 2000) || null;

  if (!name || !email || !firmName)
    return errorResponse("Name, email, and firm name are required.", 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return errorResponse("Enter a valid email.", 400);
  if (body.acceptedTerms !== true)
    return errorResponse(
      "Please accept the Terms of Service and DPA to continue.",
      400,
    );

  if (body.policyVersion !== POLICY_VERSION)
    return errorResponse(
      "Terms have changed. Reload to review the current version.",
      409,
    );
  const current = await prisma.accessRequest.findFirst({
    where: { email, status: "PENDING", policyVersion: POLICY_VERSION },
  });
  if (!current) {
    const row = await prisma.accessRequest.create({
      data: {
        name,
        email,
        firmName,
        phone,
        message,
        policyVersion: POLICY_VERSION,
        acceptedAt: new Date(),
      },
    });
    await notifyRequest(row.id);
  }
  return successResponse({ received: true });
}
