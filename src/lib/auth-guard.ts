import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

export async function getAuthSession() {
  const session = await auth();
  if (!session?.user) {
    return null;
  }
  // A still-valid session must respect membership and role changes immediately.
  const current = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { role: true, firmId: true, organizationId: true, email: true },
  });
  if (
    !current ||
    current.firmId !== session.user.firmId ||
    current.organizationId !== session.user.organizationId
  )
    return null;
  return { ...session, user: { ...session.user, ...current } };
}

export async function getOrgFirmIds() {
  const session = await getAuthSession();
  if (!session) {
    return null;
  }
  return {
    organizationId: session.user.organizationId,
    firmId: session.user.firmId,
    userId: session.user.id,
    role: session.user.role,
  };
}

export function unauthorizedResponse() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export function forbiddenResponse() {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
