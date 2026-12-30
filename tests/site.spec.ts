import { test, expect } from "@playwright/test";

for (const width of [375, 1280])
  test("Intake, navigation and chat at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    await page.goto("/");
    await expect(page.locator("h1")).toContainText("new inquiries");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if (width === 375) {
      await page.getByRole("button", { name: "Open menu" }).click();
      await expect(page.locator("#mobile-nav")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator("#mobile-nav")).toBeHidden();
      await expect(
        page.getByRole("button", { name: "Open menu" }),
      ).toBeFocused();
    }
    await page.getByText("See a sample intake").click();
    for (const action of [
      "Check for conflicts",
      "Review the match",
      "Preview the draft",
      "Restart example",
    ]) {
      await page.getByRole("button", { name: action }).click();
    }
    await expect(page.getByText("New inquiry", { exact: true })).toBeVisible();
    const launcher = page.getByRole("button", { name: /Chat with Wilson/ });
    await launcher.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(launcher).toBeFocused();
  });
test("Pricing and access form", async ({ page }) => {
  await page.goto("/pricing");
  const faq = page.getByRole("button", { name: "Is there a free trial?" });
  await faq.click();
  await expect(faq).toHaveAttribute("aria-expanded", "true");
  await page.goto("/register");
  await expect(
    page.getByRole("button", { name: "Request access" }),
  ).toBeDisabled();
  await page.goto("/login");
  await page.getByText("Forgot password?").click();
  await expect(page).toHaveURL(/forgot-password/);
});
test("Public titles, canonicals and sitemap", async ({ page, request }) => {
  const titles = new Set();
  for (const path of [
    "/",
    "/features",
    "/pricing",
    "/solutions",
    "/trust",
    "/legal/privacy",
    "/legal/terms",
    "/legal/dpa",
    "/legal/security",
  ]) {
    expect((await page.goto(path))?.status()).toBe(200);
    const title = await page.title();
    expect(titles.has(title)).toBe(false);
    titles.add(title);
    expect(
      new URL(
        (await page.locator("link[rel=canonical]").getAttribute("href")) || "",
      ).pathname,
    ).toBe(path);
  }
  expect(await (await request.get("/sitemap.xml")).text()).toContain(
    "https://legal.linoscore.com/pricing",
  );
});

test("Activated admin can sign in and export after trial expiry", async ({
  page,
  request,
}) => {
  expect(process.env.LEGAL_TEST_DATABASE).toBe("isolated");
  expect(new URL(process.env.DATABASE_URL!).hostname).toBe("127.0.0.1");
  const { PrismaClient } = await import("@prisma/client");
  const { createHash, randomUUID } = await import("node:crypto");
  const db = new PrismaClient();
  const email = randomUUID() + "@example.invalid",
    password = randomUUID(),
    token = randomUUID();
  const org = await db.organization.create({
    data: { name: "Synthetic test" },
  });
  const firm = await db.firm.create({
    data: {
      organizationId: org.id,
      name: "Example firm",
      termsAcceptedByEmail: email,
    },
  });
  try {
    await db.user.create({
      data: {
        firmId: firm.id,
        organizationId: org.id,
        email,
        role: "ADMIN",
        invitationPending: true,
        name: "Local tester",
        hashedPassword: "unset",
        passwordResetTokens: {
          create: {
            tokenHash: createHash("sha256").update(token).digest("hex"),
            expiresAt: new Date(Date.now() + 600000),
          },
        },
      },
    });
    const result = await request.post("/api/v1/auth/reset-password", {
      data: { token, password },
    });
    expect(result.status()).toBe(200);
    const active = await db.firm.findUniqueOrThrow({ where: { id: firm.id } });
    expect(active.trialEndsAt!.getTime() - Date.now()).toBeGreaterThan(
      13.99 * 86400000,
    );
    expect(
      (
        await request.post("/api/v1/auth/reset-password", {
          data: { token, password },
        })
      ).status(),
    ).toBe(400);
    await db.firm.update({
      where: { id: firm.id },
      data: { trialEndsAt: new Date(0) },
    });
    await page.goto("/login");
    await page.locator("#email").fill(email);
    await page.locator("#password").fill(password);
    await page.getByRole("button", { name: "Sign In" }).click();
    const download = page.getByRole("link", {
      name: "Download firm archive (ZIP)",
    });
    await expect(download).toBeVisible({ timeout: 10000 });
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      download.click(),
    ]);
    expect(await file.failure()).toBeNull();
    expect(file.suggestedFilename()).toMatch(/\.zip$/);
  } finally {
    await db.auditLog.deleteMany({ where: { firmId: firm.id } });
    await db.organization.delete({ where: { id: org.id } });
    await db.$disconnect();
  }
});
test("Practice-specific links lead to personalized registration", async ({
  page,
}) => {
  await page.goto("/solutions");
  await page.locator('main a[href="/solutions/immigration"]').click();
  await expect(page.locator("h1")).toContainText("Immigration");
  await page.locator('main a[href="/register?for=immigration"]').click();
  await expect(page).toHaveURL(/register\?for=immigration/);
});

test("Public contact links survive Cloudflare email rewriting and hydration", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", err => errors.push(err.message));
  page.on("console", msg => {
    if (/hydration|hydrating|#418|#425/i.test(msg.text())) errors.push(msg.text());
  });
  for (const path of ["/", "/pricing", "/trust", "/trust/faq", "/trust/questionnaire",
    "/legal/privacy", "/legal/terms", "/legal/dpa", "/legal/security"]) {
    const response = await page.goto(path);
    const html = (await response!.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
    expect(html).toContain('<!--email_off--><a href="mailto:info@linosconsulting.com">');
    expect(html.replace(/<!--email_off-->[\s\S]*?<!--\/email_off-->/g, "")).not.toContain("info@linosconsulting.com");
    await expect(page.locator('footer a[href="mailto:info@linosconsulting.com"]')).toHaveText("info@linosconsulting.com");
    await page.getByRole("button", {name:/Chat with Wilson/}).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(errors, path).toEqual([]);
  }
});

test("Marketing navigation and headings remain visible at narrow and wide widths", async ({
  page,
}) => {
  for (const path of [
    "/pricing",
    "/trust",
    "/legal/privacy",
    "/solutions",
    "/solutions/immigration",
  ]) {
    await page.goto(path);
    const header = page.locator("header.fixed");
    await expect(header).toHaveCSS("background-color", "rgb(16, 38, 64)");
    if (path.startsWith("/solutions"))
      await expect(page.locator("h1")).toHaveCSS("color", "rgb(255, 255, 255)");
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 812 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        path,
      ).toBeLessThanOrEqual(width);
      expect(
        await page.locator("h1").evaluate((e) => e.getBoundingClientRect().top),
      ).toBeGreaterThan(72);
      if (width < 1024)
        await expect(
          page.getByRole("button", { name: "Open menu" }),
        ).toBeVisible();
    }
  }
});
