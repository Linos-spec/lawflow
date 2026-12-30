import { prisma } from "./prisma";

export async function validFirmLinks(
  firmId: string,
  input: {
    clientId?: string;
    responsibleAttorneyId?: string;
    assignedTeamIds?: string[];
    assigneeId?: string | null;
  },
) {
  if (
    input.clientId &&
    !(await prisma.client.findFirst({
      where: { id: input.clientId, firmId },
      select: { id: true },
    }))
  )
    return false;
  const ids = [
    ...new Set(
      [
        input.responsibleAttorneyId,
        input.assigneeId,
        ...(input.assignedTeamIds ?? []),
      ].filter((id): id is string => !!id),
    ),
  ];
  return (
    !ids.length ||
    (await prisma.user.count({ where: { firmId, id: { in: ids } } })) ===
      ids.length
  );
}
