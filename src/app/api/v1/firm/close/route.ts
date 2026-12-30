import { getOrgFirmIds, unauthorizedResponse } from "@/lib/auth-guard";
import { successResponse, errorResponse } from "@/lib/api/response";
import { requestClosure } from "@/lib/closure";

export async function POST(req: Request) {
  const ctx = await getOrgFirmIds();
  if (!ctx?.firmId) return unauthorizedResponse();
  if (ctx.role !== "ADMIN")
    return errorResponse("Only an admin can request closure.", 403);
  const body = await req.json().catch(() => null);
  if (!body?.confirm || body.verified !== true)
    return errorResponse("Verify the archive and enter your firm name.", 400);
  try {
    const until = await requestClosure(ctx.firmId, ctx.userId, body.confirm);
    return successResponse({ retrievalUntil: until.toISOString() }, 202);
  } catch (e) {
    const message =
      e instanceof Error &&
      /^(Enter the exact|Download and verify|Finish cancellation)/.test(
        e.message,
      )
        ? e.message
        : "Unable to verify closure requirements. Your data has been retained.";
    return errorResponse(message, 409);
  }
}
