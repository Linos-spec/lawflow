import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { buffer } from "node:stream/consumers";
import { prisma as db } from "../src/lib/prisma";
import { createInvoice } from "../src/lib/invoicing";
import { firmArchive } from "../src/lib/firm-archive";
import { requestClosure, finalizeClosure } from "../src/lib/closure";
import { seatCount } from "../src/lib/stripe";

test("firm lifecycle on disposable PostgreSQL", async (t) => {
  assert.equal(process.env.LEGAL_TEST_DATABASE, "isolated");
  assert.equal(new URL(process.env.DATABASE_URL!).hostname, "127.0.0.1");
  const org = await db.organization.create({ data: { name: "Test" } });
  const organizationId = org.id;
  const firm = await db.firm.create({
    data: { organizationId, name: "First" },
  });
  const sibling = await db.firm.create({
    data: { organizationId, name: "Second" },
  });
  const firmId = firm.id;
  const tmp = mkdtempSync(tmpdir() + "/firm-test-");
  t.after(async () => {
    rmSync(tmp, { recursive: true, force: true });
    await db.auditLog.deleteMany({ where: { firmId } });
    await db.organization.delete({ where: { id: organizationId } });
    await db.$disconnect();
  });
  const user = await db.user.create({
    data: {
      organizationId,
      firmId,
      role: "ADMIN",
      email: randomUUID() + "@example.invalid",
      name: "Tester",
      hashedPassword: "never-export",
    },
  });
  const userId = user.id;
  const client = await db.client.create({
    data: { name: "Test client", firmId },
  });
  const matter = await db.case.create({
    data: { title: "Example", firmId, caseNumber: "A", clientId: client.id },
  });
  const caseId = matter.id;
  const base = { firmId, userId, caseId, dueDate: new Date() };
  await t.test("pending seats are excluded", async () => {
    await db.user.create({
      data: {
        organizationId,
        firmId,
        invitationPending: true,
        email: randomUUID() + "@example.invalid",
        name: "Invite",
        hashedPassword: "never-export",
      },
    });
    assert.equal(await seatCount(firmId), 1);
  });
  await t.test(
    "concurrent invoices claim time once, serialize manual numbers and replay retries",
    async () => {
      await db.timeEntry.create({
        data: {
          firmId,
          userId,
          caseId,
          hours: 1.5,
          rate: 200,
          date: new Date(),
          description: "time",
        },
      });
      const results = await Promise.allSettled([
        createInvoice(base),
        createInvoice(base),
      ]);
      assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
      const billed = await db.billingRecord.findFirstOrThrow({
        where: { firmId },
        include: { lineItems: true },
      });
      assert.equal(Number(billed.totalAmount), 300);
      assert.ok(billed.lineItems[0].timeEntryId);
      const input = {
        ...base,
        manual: {
          caseId,
          clientId: client.id,
          billingType: "HOURLY" as const,
          dueDate: new Date().toISOString(),
          lineItems: [{ quantity: 1, rate: 1.005, description: "manual" }],
        },
      };
      const invoices = await Promise.all(
        ["a", "a", "b"].map((requestId) =>
          createInvoice({ ...input, requestId }),
        ),
      );
      assert.equal(invoices[0].id, invoices[1].id);
      assert.equal(Number(invoices[0].totalAmount), 1.01);
      assert.notEqual(invoices[0].invoiceNumber, invoices[2].invoiceNumber);
      await assert.rejects(
        createInvoice({
          ...input,
          manual: { ...input.manual, clientId: "wrong" },
        }),
      );
    },
  );
  await t.test(
    "archive includes original file bytes and excludes credentials",
    async () => {
      await assert.rejects(
        requestClosure(firmId, userId, firm.name),
        /archive/,
      );
      const doc = await db.document.create({
        data: { title: "doc", originalName: "test.txt", firmId },
      });
      const version = await db.documentVersion.create({
        data: {
          documentId: doc.id,
          data: Buffer.from("test"),
          fileName: "test.txt",
          versionNumber: 1,
          size: 4,
          mimeType: "text/plain",
        },
      });
      const file = tmp + "/export.zip";
      writeFileSync(file, await buffer(await firmArchive(firmId, userId)));
      const extract = (path: string) =>
        execFileSync("unzip", ["-p", file, path], { encoding: "utf8" });
      assert.equal(extract("files/" + version.id), "test");
      assert.equal(JSON.parse(extract("manifest.json")).counts.timeEntries, 1);
      assert.ok(!extract("records.json").includes("never-export"));
    },
  );
  await t.test(
    "closure blocks unresolved billing, enforces retrieval and preserves sibling firm",
    async () => {
      await db.firm.update({
        where: { id: firmId },
        data: { subscriptionStatus: "active" },
      });
      await assert.rejects(
        requestClosure(firmId, userId, firm.name),
        /cancellation/,
      );
      await db.firm.update({
        where: { id: firmId },
        data: { subscriptionStatus: null },
      });
      await requestClosure(firmId, userId, firm.name);
      await assert.rejects(finalizeClosure(firmId), /incomplete/);
      await db.firm.update({
        where: { id: firmId },
        data: { closureRequestedAt: new Date(0) },
      });
      await finalizeClosure(firmId);
      assert.equal(await db.firm.count({ where: { organizationId } }), 1);
      assert.ok(await db.firm.findUnique({ where: { id: sibling.id } }));
      assert.equal(await db.user.count({ where: { firmId } }), 0);
    },
  );
});
