import type { Prisma } from "@prisma/client";
import type { Plan } from "./family-plan";
export async function syncTasks(
  tx: Prisma.TransactionClient,
  plan: Plan,
  firmId: string,
  caseId: string,
  userId: string | null,
  attorney: string | null,
) {
  const reminders = [
    ...plan.documents
      .filter(
        (d) => d.due && !["Reviewed", "Not applicable"].includes(d.status),
      )
      .map((d) => ({
        title: "Disclosure · " + d.name,
        dueDate: new Date(d.due!),
        assigneeId: d.reviewer || attorney || userId,
      })),
    ...(plan.records ?? [])
      .filter((r) => r.kind === "Court order" && !r.done)
      .map((r) => ({
        title: "Verify compliance · " + r.title,
        dueDate: new Date(r.date),
        assigneeId: attorney || userId,
      })),
  ];
  const active = await tx.task.findMany({
    where: {
      caseId,
      firmId,
      stepKey: "family-followup",
      status: { notIn: ["CANCELLED", "DONE"] },
    },
  });
  for (const task of reminders) {
    const prior = active.findIndex(
      (t) =>
        t.title === task.title &&
        t.dueDate?.getTime() === +task.dueDate &&
        t.assigneeId === task.assigneeId,
    );
    if (prior !== -1) active.splice(prior, 1);
    else
      await tx.task.create({
        data: {
          ...task,
          stepKey: "family-followup",
          caseId,
          firmId,
          priority: "HIGH",
        },
      });
  }

  const completed = new Set([
    ...plan.documents
      .filter((d) => d.status === "Reviewed")
      .map((d) => "Disclosure · " + d.name),
    ...(plan.records ?? [])
      .filter((r) => r.kind === "Court order" && r.done)
      .map((r) => "Verify compliance · " + r.title),
  ]);
  for (const t of active)
    await tx.task.update({
      where: { id: t.id },
      data: { status: completed.has(t.title) ? "DONE" : "CANCELLED" },
    });
}
