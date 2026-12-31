import { test, expect, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { hash } from "bcryptjs";
import sharp from "sharp";

test("Each firm can configure its own invoice branding on mobile and desktop", async ({
  browser,
}) => {
  test.setTimeout(90000);
  expect(process.env.LEGAL_TEST_DATABASE).toBe("isolated");
  expect(new URL(process.env.DATABASE_URL!).hostname).toBe("127.0.0.1");
  const db = new PrismaClient();
  const orgs: string[] = [];
  const firms: string[] = [];
  const pages: Page[] = [];
  try {
    for (const [i, width] of [390, 1440].entries()) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      pages.push(page);
      const name = "Example Practice " + i;
      const email = randomUUID() + "@example.invalid";
      const password = randomUUID();
      const org = await db.organization.create({ data: { name } });
      orgs.push(org.id);
      const firm = await db.firm.create({
        data: {
          name,
          organizationId: org.id,
          termsAcceptedByEmail: email,
          trialEndsAt: new Date(Date.now() + 86400000),
        },
      });
      firms.push(firm.id);
      await db.user.create({
        data: {
          name,
          email,
          role: "ADMIN",
          organizationId: org.id,
          firmId: firm.id,
          hashedPassword: await hash(password, 10),
        },
      });
      await page.goto("/login");
      await page.locator("#email").fill(email);
      await page.locator("#password").fill(password);
      await page.getByRole("button", { name: "Sign In" }).click();
      await expect(page.locator(".case-ring")).toBeVisible({ timeout: 12000 });
      await page.goto("/settings?tab=firm");
      await expect(
        page.getByPlaceholder("e.g. Mitchell & Associates"),
      ).toHaveValue(name);
      await expect(page.getByAltText("Invoice logo preview")).toHaveCount(0);
      await page
        .getByPlaceholder("123 Legal Ave", { exact: false })
        .fill(i + " Example Road");
      await page
        .getByPlaceholder("contact@yourfirm.com")
        .fill("billing" + i + "@example.invalid");
      await page.locator('input[type="tel"]').fill("555-010" + i);
      await page
        .getByPlaceholder("https://yourfirm.com")
        .fill("https://office" + i + ".example.invalid");
      const image = sharp({
        create: {
          width: 200,
          height: 120,
          channels: 3,
          background: i ? "#123456" : "#976500",
        },
      });
      await page.locator("#invoice-logo").setInputFiles({
        name: i ? "sample.jpg" : "sample.png",
        mimeType: i ? "image/jpeg" : "image/png",
        buffer: await (i ? image.jpeg() : image.png()).toBuffer(),
      });
      await expect(page.getByAltText("Invoice logo preview")).toBeVisible();
      await page
        .locator("#payment-instructions")
        .fill("Example payment reference " + i);
      await page
        .getByLabel("Default email subject")
        .fill("Office " + i + " - {invoiceNumber}");
      await page
        .getByLabel("Default message (optional)")
        .fill("From office " + i);
      await page.getByRole("button", { name: "Save Changes" }).click();
      await expect(page.getByText("Firm details saved")).toBeVisible();
    }
    const logos: string[] = [];
    for (const [i, page] of pages.entries()) {
      await page.reload();
      await expect(page.getByAltText("Invoice logo preview")).toBeVisible();
      await expect(page.getByLabel("Default email subject")).toHaveValue(
        "Office " + i + " - {invoiceNumber}",
      );
      await expect(page.getByLabel("Default message (optional)")).toHaveValue(
        "From office " + i,
      );
      await expect(page.locator("#payment-instructions")).toHaveValue(
        "Example payment reference " + i,
      );
      const data = (await (await page.request.get("/api/v1/firm")).json()).data;
      expect(data).toMatchObject({
        id: firms[i],
        address: i + " Example Road",
        phone: "555-010" + i,
        email: "billing" + i + "@example.invalid",
        website: "https://office" + i + ".example.invalid",
      });
      expect(data.invoiceLogo).toMatch(/^data:image\/png;base64,/);
      logos.push(data.invoiceLogo);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      ).toBe(true);
    }
    expect(logos[0]).not.toBe(logos[1]);
    await test.step("Billing users cannot preview or email another firm’s invoice", async () => {
      const firmId = firms[0];
      const client = await db.client.create({
        data: { firmId, name: "Private sample client" },
      });
      const matter = await db.case.create({
        data: {
          firmId,
          title: "Test matter",
          clientId: client.id,
          caseNumber: "TEST-01",
        },
      });
      const record = await db.billingRecord.create({
        data: {
          firmId,
          clientId: client.id,
          caseId: matter.id,
          invoiceNumber: "INV-100",
          totalAmount: 400,
          paidAmount: 400,
          paymentStatus: "PAID",
        },
      });
      const endpoint = "/api/v1/billing/" + record.id + "/test-invoice";
      const preview = {
        action: "preview",
        updatedAt: record.updatedAt.toISOString(),
      };
      const other = pages[1].request;
      const otherUser = await db.user.findFirstOrThrow({
        where: { firmId: firms[1] },
      });
      for (const data of [
        preview,
        { ...preview, action: "send", confirmAccount: otherUser.email },
      ]) {
        expect((await other.post(endpoint, { data })).status()).toBe(404);
      }
      const own = pages[0].request;
      const admin = await db.user.findFirstOrThrow({ where: { firmId } });
      await db.user.update({
        where: { id: admin.id },
        data: { role: "PARTNER" },
      });
      try {
        const result = await own.post(endpoint, { data: preview });
        expect(result.status()).toBe(200);
        const { html, version, subject } = (await result.json()).data;
        expect(subject).toBe("Office 0 - INV-100");
        expect(html).toContain("From office 0");
        expect(
          (
            await own.patch("/api/v1/firm", {
              data: { invoiceEmailSubject: "Unauthorized" },
            })
          ).status(),
        ).toBe(403);
        expect(html).toContain("Private sample client");
        expect(html).not.toContain("Payment instructions");
        await db.client.update({
          where: { id: client.id },
          data: { name: "Updated sample client" },
        });
        const send = {
          ...preview,
          action: "send",
          confirmAccount: admin.email,
        };
        expect(
          (await own.post(endpoint, { data: { ...send, version } })).status(),
        ).toBe(409);
        await db.client.update({
          where: { id: client.id },
          data: { email: admin.email },
        });
        expect((await own.post(endpoint, { data: send })).status()).toBe(409);
      } finally {
        await db.user.update({
          where: { id: admin.id },
          data: { role: "ADMIN" },
        });
      }
    });
    await pages[0].getByRole("button", { name: "Remove logo" }).click();
    await pages[0].getByRole("button", { name: "Save Changes" }).click();
    await expect(pages[0].getByText("Firm details saved")).toBeVisible();
    await pages[0].reload();
    await expect(pages[0].locator("#payment-instructions")).toHaveValue(
      "Example payment reference 0",
    );
    await expect(pages[0].getByAltText("Invoice logo preview")).toHaveCount(0);
    await pages[1].reload();
    await expect(pages[1].getByAltText("Invoice logo preview")).toHaveAttribute(
      "src",
      logos[1],
    );
  } finally {
    for (const page of pages) await page.close();
    await db.auditLog.deleteMany({ where: { firmId: { in: firms } } });
    await db.organization.deleteMany({ where: { id: { in: orgs } } });
    await db.$disconnect();
  }
});
