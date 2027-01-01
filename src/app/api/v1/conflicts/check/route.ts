import { NextRequest } from "next/server";
import { getOrgFirmIds, unauthorizedResponse } from "@/lib/auth-guard";
import { successResponse, errorResponse } from "@/lib/api/response";
import { matterScreen } from "@/lib/matter-screen";
import { can } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

/** Ad-hoc conflict check for a name (+ adverse parties) — used during case intake. */
export async function POST(request: NextRequest) {
  const ctx = await getOrgFirmIds();
  if (!ctx || !ctx.firmId) return unauthorizedResponse();

  const body = await request.json().catch(() => null);
  const name = (body?.name || "").trim();
  if (!name) return errorResponse("A name is required", 400);
  const adverseParties = Array.isArray(body?.adverseParties)
    ? body.adverseParties
    : [];

  const clientId =
    typeof body.clientId === "string" ? body.clientId : undefined;
  if (
    clientId &&
    !(await prisma.client.findFirst({
      where: { id: clientId, firmId: ctx.firmId },
    }))
  )
    return errorResponse("Client not found", 404);
  const result = await matterScreen(prisma, ctx.firmId, {
    clientId,
    name,
    aliases: Array.isArray(body.aliases)
      ? body.aliases.filter((v: unknown) => typeof v === "string")
      : [],
    opposingParties: adverseParties,
  });
  return successResponse({
    ...result,
    canReview: can(ctx.role, "conflict.review"),
  });
}
