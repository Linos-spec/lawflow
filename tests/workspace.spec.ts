import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { hash } from "bcryptjs";

test("Firm overview, deadline filters, global lookup and case preview", async ({
  page,
  request,
}) => {
  test.setTimeout(210000);
  expect(process.env.LEGAL_TEST_DATABASE).toBe("isolated");
  expect(new URL(process.env.DATABASE_URL!).hostname).toBe("127.0.0.1");
  expect((await request.get("/api/v1/overview")).status()).toBe(401);
  const db = new PrismaClient();
  const email = randomUUID() + "@example.invalid",
    password = randomUUID();
  const org = await db.organization.create({
    data: { name: "Example practice" },
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let cleanupFirm = "";
  try {
    const firm = await db.firm.create({
      data: {
        name: "Westbridge Law Group",
        organizationId: org.id,
        termsAcceptedByEmail: email,
        trialEndsAt: new Date(Date.now() + 864000000),
      },
    });
    const firmId = firm.id;
    cleanupFirm = firm.id;
    const user = await db.user.create({
      data: {
        firmId,
        organizationId: org.id,
        email,
        name: "Amelia Morgan",
        role: "ADMIN",
        hashedPassword: await hash(password, 10),
      },
    });
    const client = await db.client.create({
      data: { firmId, name: "Alder & Co." },
    });
    const titles = [
      "Alder acquisition",
      "Harbor lease renewal",
      "Bennett estate",
      "Northline employment dispute",
      "Linden trademark application",
    ];
    await db.case.createMany({
      data: Array.from({ length: 128 }, (_, i) => ({
        firmId,
        clientId: client.id,
        responsibleAttorneyId: user.id,
        caseNumber: "MAT-" + (1200 + i),
        title: titles[i] || "Practice matter " + i,
        status:
          i % 11 === 0
            ? ("CLOSED" as const)
            : i % 5 === 0
              ? ("PENDING" as const)
              : i % 4 === 0
                ? ("OPEN" as const)
                : ("ACTIVE" as const),
        updatedAt: new Date(Date.now() - i * 60000),
      })),
    });
    const cases = await db.case.findMany({
      where: { firmId },
      orderBy: { updatedAt: "desc" },
      take: 5,
    });
    const tasks = [
      "File disclosure statement",
      "Submit revised lease",
      "Review executor affidavit",
      "Prepare witness list",
      "Respond to examiner",
    ];
    await db.deadline.createMany({
      data: cases.map((c, i) => ({
        caseId: c.id,
        firmId,
        title: tasks[i],
        priority:
          i < 2
            ? ("HIGH" as const)
            : i === 4
              ? ("LOW" as const)
              : ("MEDIUM" as const),
        status: i === 0 ? ("OVERDUE" as const) : ("PENDING" as const),
        dueDate: new Date(
          new Date(Date.now() + (i * 2 - 1) * 86400000)
            .toISOString()
            .slice(0, 10),
        ),
      })),
    });
    const invoice = await db.billingRecord.create({
      data: {
        firmId,
        clientId: client.id,
        caseId: cases[0].id,
        invoiceNumber: "INV-948",
        lineItems: {
          create: {
            description: "Commercial lease review and negotiation",
            quantity: 30,
            rate: 650,
            amount: 19500,
          },
        },
        totalAmount: 19500,
        paidAmount: 1250,
        paymentStatus: "PARTIAL",
      },
    });
    await page.setViewportSize({ width: 1440, height: 1024 });
    await page.goto("/login");
    await page.locator("#email").fill(email);
    await page.locator("#password").fill(password);
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page.locator(".case-ring strong")).toHaveText("128", {
      timeout: 10000,
    });
    await expect(page.getByText("$18,250.00")).toBeVisible();
    const shot = async (name: string) => {
      if (process.env.WORKSPACE_SHOTS)
        await page.screenshot({
          path: "../" + name + ".png",
          animations: "disabled",
        });
    };
    await page.mouse.move(0, 0);
    await shot("dashboard-desktop");
    await page.getByRole("button", { name: "Pending", exact: true }).click();
    await expect(page.getByText(tasks[0])).toHaveCount(0);
    await page.getByRole("button", { name: "All", exact: true }).click();
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await page.getByRole("button", { name: "Expand sidebar" }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await shot("dashboard-mobile");
    await page.getByRole("button", { name: "Ask Linoscore AI" }).click();
    await page.getByRole("button", { name: "Close AI assistant" }).click();
    expect(
      await page
        .locator("main")
        .evaluate((e) => e.scrollWidth <= e.clientWidth),
    ).toBe(true);
    await page.getByRole("button", { name: "Search workspace" }).click();
    await page.getByLabel("Search workspace records").fill("MAT-1327");
    await expect(
      page.getByRole("dialog").getByText(/Practice matter 127/),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 1440, height: 1024 });
    await page.getByRole("link", { name: "Cases", exact: true }).click();
    await expect(page.getByText(/of 128 cases/)).toBeVisible();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByText(/26–50 of 128/)).toBeVisible();
    await page.getByLabel("Search cases", { exact: true }).fill("MAT-1327");
    await page
      .getByRole("button", { name: "Preview Practice matter 127" })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Case preview" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByLabel("Search cases", { exact: true }).fill("");
    await expect(page.getByText(/of 128 cases/)).toBeVisible();
    await page.getByLabel("Search cases", { exact: true }).blur();
    await page.mouse.move(0, 0);
    await shot("workspace-cases");
    await page.getByRole("button", { name: "Compact", exact: true }).click();
    await page
      .getByRole("button", { name: "Preview Harbor lease renewal" })
      .click();
    await shot("workspace-preview");
    await page.keyboard.press("Escape");
    const lead = await db.lead.create({
      data: { firmId, name: "Taylor Grant", email: "taylor@example.invalid" },
    });
    const portalToken = randomUUID();
    await db.case.update({
      where: { id: cases[1].id },
      data: { portalEnabled: true, portalToken },
    });
    const doc = await db.document.create({
      data: {
        firmId,
        caseId: cases[1].id,
        clientId: client.id,
        title: "Office lease",
        documentType: "CONTRACT",
        originalName: "lease.txt",
      },
    });
    const version = await db.documentVersion.create({
      data: {
        documentId: doc.id,
        versionNumber: 1,
        fileName: "lease.txt",
        mimeType: "text/plain",
        size: 7,
        data: Buffer.from("Example"),
      },
    });
    await db.document.update({
      where: { id: doc.id },
      data: { currentVersionId: version.id },
    });
    const signing = await db.signatureRequest.create({
      data: { firmId, documentId: doc.id, signerName: "Taylor Grant" },
    });
    await db.client.createMany({
      data: Array.from({ length: 52 }, (_, i) => ({
        firmId,
        name: "Example client " + i,
        clientType: "INDIVIDUAL" as const,
      })),
    });
    const paths = [
      "/clients",
      "/clients/new",
      "/clients/" + client.id,
      "/clients/" + client.id + "/edit",
      "/documents",
      "/documents/" + doc.id,
      "/deliveries",
      "/billing",
      "/billing/new",
      "/billing/" + invoice.id,
      "/deadlines",
      "/deadlines/new",
      "/leads",
      "/leads/" + lead.id,
      "/cases",
      "/cases/" + cases[0].id,
      "/ai-intake",
      "/ai",
      "/ai-employee",
      "/ai-employee/review",
      "/settings",
      "/help",
      "/cases/new",
      "/cases/import",
      "/cases/" + cases[1].id,
      "/cases/" + cases[1].id + "/draft",
      "/portal/" + portalToken,
      "/sign/" + signing.token,
      "/consult/" + firm.publicId,
      "/admin",
    ];
    for (const alias of ["/intake", "/intake/new"]) {
      const redirect = await page.request.get(alias, { maxRedirects: 0 });
      expect(redirect.status()).toBe(307);
      expect(new URL(redirect.headers().location, page.url()).pathname).toBe(
        "/leads",
      );
    }
    const failures: string[] = [];
    for (const path of paths) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(200);
      const slug = path.split("/")[1];
      await page.waitForLoadState("networkidle");
      await expect(page.locator("body")).not.toContainText("Application error");
      if (path === "/billing/" + invoice.id)
        await expect(page.getByText("Due: Not set")).toBeVisible();
      if (path === "/billing") {
        await expect(page.getByText("$1,250.00")).toBeVisible();
        await page
          .getByRole("button", { name: "Partial", exact: true })
          .click();
        await expect(page.getByRole("link", { name: "INV-948" })).toBeVisible();
      }
      if (path === "/clients") {
        await expect(page.getByText(/of 53 clients/)).toBeVisible();
        await page.getByLabel("Search clients", { exact: true }).fill("Alder");
        await expect(
          page.getByRole("link", { name: "Alder & Co.", exact: true }),
        ).toBeVisible();
        await page.getByLabel("Search clients", { exact: true }).fill("");
        await expect(page.getByText(/of 53 clients/)).toBeVisible();
      }
      if (path === "/deadlines") {
        await page
          .getByRole("button", { name: "Overdue", exact: true })
          .click();
        await expect(page.getByText(tasks[0])).toBeVisible();
        await expect(page.getByText(tasks[1])).toHaveCount(0);
        await page.getByRole("button", { name: "All", exact: true }).click();
        await expect(page.getByText(tasks[1])).toBeVisible();
      }
      if (path === "/documents") {
        await page.getByRole("button", { name: /Contracts/ }).click();
        await expect(
          page.getByText("Office lease", { exact: true }),
        ).toBeVisible();
      }
      if (path === "/settings") {
        for (const tab of await page.locator(".lf-tabs button").all()) {
          await tab.click();
          await expect(tab).toHaveAttribute("aria-pressed", "true");
        }
      }
      if (slug === "sign")
        await expect(page.getByText(/Please review and/)).toBeVisible();
      if (slug === "portal")
        await expect(page.getByText(/Your case portal/)).toBeVisible();
      const file =
        slug +
        (path.split("/").length > 3
          ? "-" + path.split("/")[3]
          : path.split("/").length > 2
            ? "-" +
              (["new", "import", "review"].includes(path.split("/")[2])
                ? path.split("/")[2]
                : "detail")
            : "");
      if (process.env.WORKSPACE_SHOTS) await shot("module-" + file);
      for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        if (width === 320 && path === "/billing/new") {
          await page.getByRole("button", { name: "Add Line" }).click();
          const description = page.getByLabel("Description for line 2");
          await description.fill("Document review");
          expect(
            await description.evaluate((e) => e.clientWidth),
          ).toBeGreaterThan(180);
          await page.getByLabel("Remove line 2").click();
        }
        if (width === 390 && path === "/settings") {
          const section = page.getByLabel("Settings section");
          await section.selectOption("profile");
          await expect(section).toHaveValue("profile");
        }
        if (width === 320 && path === "/documents") {
          const picker = page.getByLabel("Smart folder", { exact: true });
          await picker.selectOption("all");
          await expect(picker).toHaveValue("all");
        }
        if (width === 320 && path === "/ai-employee") {
          await expect(page.locator(".pipeline-steps li")).toHaveCount(9);
        }
        if (width === 320 && path === "/settings") {
          await page.getByLabel("Settings section").selectOption("audit");
          await expect(page.getByLabel("Search audit log")).toBeVisible();
          await page.waitForLoadState("networkidle");
        }
        if (width === 320 && path === "/cases/" + cases[0].id) {
          await page.getByLabel("Case section").selectOption("billing");
          await expect(
            page.getByText("Not set", { exact: true }),
          ).toBeVisible();
        }
        if (width === 320 && path === "/cases") {
          await expect(page.getByLabel("Sort by matter")).toBeVisible();
          await expect(page.locator(".matter-table th:visible")).toHaveCount(2);
          await page
            .locator(".matter-table tbody [aria-haspopup=menu]")
            .first()
            .click();
          await expect(
            page.getByRole("menuitem", { name: "View" }),
          ).toBeVisible();
          await page
            .locator(".matter-table tbody [aria-haspopup=menu]")
            .first()
            .click();
        }
        if (width <= 390) {
          const clipped = await page
            .locator(".stack-table")
            .evaluateAll((tables) =>
              tables.some(
                (t) =>
                  t.parentElement!.scrollWidth >
                  t.parentElement!.clientWidth + 1,
              ),
            );
          expect(clipped, path).toBe(false);
        }
        const overflow = await page.evaluate(() => {
          const el =
            document.querySelector("main#main-content") ??
            document.documentElement;
          return el.scrollWidth - el.clientWidth;
        });
        if (overflow > 2)
          failures.push(file + " " + width + " overflows " + overflow);
        if (width === 390 && process.env.WORKSPACE_SHOTS)
          await shot("mobile-" + file);
      }
    }
    expect(failures).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    await db.auditLog.deleteMany({ where: { firmId: cleanupFirm } });
    await db.organization.delete({ where: { id: org.id } });
    await db.$disconnect();
  }
});
