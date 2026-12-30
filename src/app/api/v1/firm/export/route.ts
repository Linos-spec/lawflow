import { Readable } from "node:stream";
import { getOrgFirmIds, unauthorizedResponse } from "@/lib/auth-guard";
import { errorResponse } from "@/lib/api/response";
import { firmArchive } from "@/lib/firm-archive";

export async function GET() {
  const ctx = await getOrgFirmIds();
  if (!ctx?.firmId) return unauthorizedResponse();
  if (ctx.role !== "ADMIN")
    return errorResponse("Only admins can export firm data.", 403);
  const archive = await firmArchive(ctx.firmId, ctx.userId);
  return new Response(Readable.toWeb(archive) as ReadableStream, {
    headers: {
      "Content-Type": "application/zip",
      "Cache-Control": "private, no-store",
      "Content-Disposition":
        'attachment; filename="firm-export-' +
        new Date().toISOString().slice(0, 10) +
        '.zip"',
    },
  });
}
