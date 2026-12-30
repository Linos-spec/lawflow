import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { ZipFile } from "yazl";
import { prisma } from "./prisma";
import { readFile } from "./storage";

export async function firmArchive(firmId: string, userId: string) {
  const actor = await prisma.user.findFirstOrThrow({
    where: { id: userId, firmId, role: "ADMIN" },
    select: { name: true },
  });
  const where = { firmId };
  // One consistent metadata snapshot. Fetch immutable file versions by ID sequentially.
  const data = await prisma.$transaction(
    async (tx) => ({
      firm: await tx.firm.findUniqueOrThrow({
        where: { id: firmId },
        select: {
          id: true,
          name: true,
          address: true,
          email: true,
          phone: true,
          website: true,
          createdAt: true,
        },
      }),
      users: await tx.user.findMany({
        where,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
        },
      }),
      clients: await tx.client.findMany({ where }),
      contacts: await tx.relatedContact.findMany({ where }),
      cases: await tx.case.findMany({
        where,
        omit: { portalToken: true, portalPinHash: true },
      }),
      messages: await tx.portalMessage.findMany({ where }),
      leads: await tx.lead.findMany({ where }),
      intakeForms: await tx.intakeForm.findMany({ where }),
      intakeEvents: await tx.intakeEvent.findMany({ where }),
      conflicts: await tx.conflictCheck.findMany({ where }),
      deadlines: await tx.deadline.findMany({ where }),
      tasks: await tx.task.findMany({ where }),
      workflows: await tx.workflowTemplate.findMany({ where }),
      delivery: await tx.deliveryRequest.findMany({ where }),
      signatures: await tx.signatureRequest.findMany({
        where,
        omit: { token: true },
      }),
      billing: await tx.billingRecord.findMany({
        where,
        include: { lineItems: true },
      }),
      timeEntries: await tx.timeEntry.findMany({ where }),
      documents: await tx.document.findMany({ where }),
      versions: await tx.documentVersion.findMany({
        where: { document: where },
        omit: { data: true, storageKey: true },
      }),
      audit: await tx.auditLog.findMany({ where }),
    }),
    { isolationLevel: "RepeatableRead", timeout: 60000 },
  );
  const zip = new ZipFile();
  const stream = zip.outputStream as Readable;
  zip.on("error", (err) => stream.destroy(err));
  const files: { path: string; sha256: string; bytes: number }[] = [];
  function record(path: string, bytes: Buffer) {
    files.push({
      path,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      bytes: bytes.length,
    });
    return bytes;
  }
  zip.addBuffer(
    record("records.json", Buffer.from(JSON.stringify(data))),
    "records.json",
  );
  for (const version of data.versions) {
    const path = "files/" + version.id;
    zip.addReadStreamLazy(path, { compress: false }, (cb) => {
      prisma.documentVersion
        .findFirstOrThrow({
          where: { id: version.id, document: where },
          select: { storageKey: true, data: true },
        })
        .then(readFile)
        .then((bytes) => {
          if (bytes.length !== version.size)
            throw new Error("Incomplete document version");
          cb(null, Readable.from(record(path, bytes)));
        })
        .catch((err) => stream.destroy(err));
    });
  }
  zip.addReadStreamLazy("manifest.json", (cb) => {
    const exportedAt = new Date();
    const counts = Object.fromEntries(
      Object.entries(data).map(([key, v]) => [
        key,
        Array.isArray(v) ? v.length : 1,
      ]),
    );
    prisma
      .$transaction([
        prisma.firm.update({ where: { id: firmId }, data: { exportedAt } }),
        prisma.auditLog.create({
          data: {
            firmId,
            userId,
            actorName: actor.name,
            action: "firm.export",
            entity: "Firm",
            entityId: firmId,
            details: "Archive generated",
          },
        }),
      ])
      .then(() =>
        cb(
          null,
          Readable.from(
            Buffer.from(JSON.stringify({ exportedAt, counts, files }, null, 2)),
          ),
        ),
      )
      .catch((err) => stream.destroy(err));
  });
  zip.end();
  return stream;
}
