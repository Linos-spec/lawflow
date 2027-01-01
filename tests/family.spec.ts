import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";
import { randomUUID } from "node:crypto";
test("Instant demo needs no real account or client", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/register?for=family");
  await page.getByRole("link", { name: "Try the family law demo" }).click();
  for (const name of ["Hold for review", "Confirm June 10"])
    await page.getByRole("button", { name }).click();
  await page.getByLabel("Income statement").selectOption("Received");
  await page.getByRole("button", { name: "Update checklist" }).click();
  await expect(page.getByText("Your case overview")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await page.getByText("Restart demo").click();
  await expect(page.getByText("Review the parties")).toBeVisible();
});
test("Family intake, safe contact, review, checklist and hearing confirmation", async ({
  page,
  request,
}) => {
  test.setTimeout(90000);
  expect(process.env.LEGAL_TEST_DATABASE).toBe("isolated");
  expect(new URL(process.env.DATABASE_URL!).hostname).toBe("127.0.0.1");
  const db = new PrismaClient(),
    password = randomUUID(),
    email = randomUUID() + "@example.invalid";
  const organization = await db.organization.create({
    data: { name: "Family test" },
  });
  const firm = await db.firm.create({
    data: {
      organizationId: organization.id,
      name: "Willow Test",
      trialEndsAt: new Date(Date.now() + 86400000),
      termsAcceptedByEmail: email,
      aiAutoCreateMatter: false,
      aiModeEnabled: false,
      aiAutoEngagementLetter: false,
    },
  });
  const firmId = firm.id;
  const user = await db.user.create({
    data: {
      firmId,
      organizationId: organization.id,
      role: "ADMIN",
      email,
      name: "Family Reviewer",
      hashedPassword: await hash(password, 10),
    },
  });
  try {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/consult/" + firm.publicId);
    await page.getByPlaceholder("Jane Doe").fill("Alex Rivera");
    await page.getByPlaceholder("you@email.com").fill("alex@example.invalid");
    const next = () =>
      page.getByRole("button", { name: "Continue" }).click({ timeout: 5000 });
    await next();
    await page
      .getByRole("button", { name: "Family Law", exact: true })
      .click({ timeout: 5000 });
    await next();
    await page.getByLabel(/Upcoming hearing/).fill("Hearing on May 18, 2030");
    await page.getByLabel("Contact restrictions").fill("Shared inbox");
    await page.getByRole("button", { name: "Child custody" }).click();
    await next();
    await page.getByPlaceholder(/Share as much/).fill("Parenting schedule");
    await next();
    await page
      .getByPlaceholder("e.g. Acme Corp, John Smith")
      .fill("Jamie Sample");
    await next();
    await expect(page.getByText("Jamie Sample")).toBeVisible();
    await page.getByRole("checkbox").check();
    const response = page.waitForResponse((r) =>
      r.url().endsWith("/api/public/leads"),
    );
    await page.getByRole("button", { name: "Submit request" }).click();
    const res = await response;
    expect(res.status()).toBe(201);
    const id = (await res.json()).data.leadId;
    await page.goto("/login");
    await page.fill("#email", email);
    await page.fill("#password", password);
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await button("Sign In").click();
    await expect(page.locator(".case-ring")).toBeVisible({ timeout: 14000 });
    const api = page.request;
    const post = async (path: string, data: object, status = 201) => {
      const r = await api.post("/api/v1/" + path, { data });
      const j = await r.json();
      expect(r.status(), path + " " + (j.error || "")).toBe(status);
      return j.data;
    };
    const get = async (path: string) =>
      (await (await api.get("/api/v1/" + path)).json()).data;
    await page.goto("/leads/" + id);
    await expect(page.getByText(/Reported dates/)).toContainText("May 18");
    await expect(button("Convert to client")).toBeDisabled();
    await post("leads/" + id + "/convert", {}, 409);
    await page.getByLabel("Open a family matter").check();
    await button("Convert to client").click();
    await db.firm.update({where:{id:firmId},data:{aiAutoCreateMatter:true}});
    await expect(page.getByText(/Date awaiting review/)).toContainText(
      "Family Reviewer",
    );
    const lead = await get("leads/" + id);
    const caseId = lead.convertedCaseId,
      clientId = lead.convertedClientId;
    const path = "cases/" + caseId;
    const matter = await get(path);
    expect(matter).toMatchObject({
      matterSubtype: "Child custody",
      opposingParties: ["Jamie Sample"],
      hearingOwnerId: user.id,
      deadlines: [],
      client: {
        preferredContactMethod: "PORTAL",
        permitEmail: false,
        communicationRestrictions: "Shared inbox",
      },
    });
    expect((await get(path + "/tasks")).length).toBe(5);
    expect((await get("overview")).hearingReviews[0].id).toBe(caseId);
    await page.getByLabel("Verified date").fill("2030-05-18");
    const confirm = button("Confirm hearing");
    await confirm.click();
    await expect(confirm).toHaveCount(0);
    await post(
      path + "/family",
      {
        action: "confirm",
        title: "Duplicate",
        updatedAt: matter.updatedAt,
        date: "2030-05-18",
      },
      409,
    );
    expect((await get(path)).deadlines).toHaveLength(1);
    expect((await get("overview")).hearingReviews).toHaveLength(0);
    expect((await get("overview")).deadlines[0].title).toBe(
      "Family court hearing",
    );
    await page.getByText(/People and documents/).click();
    await button("Add related person").click();
    await page.getByLabel("Party role 1").selectOption("Child");
    await page.getByLabel("Party name 1").fill("Fictional Child");
    await page.getByLabel("Document status 2").selectOption("Received");
    const saved = page.waitForResponse((r) => r.url().endsWith("/family"));
    await button("Save checklist").click();
    expect((await saved).ok()).toBe(true);
    const plan = (await get(path)).familyPlan;
    expect(plan.parties[0].role).toBe("Child");
    expect(plan.documents[1].status).toBe("Received");
    const invoice = await post("billing", {
      caseId,
      clientId,
      dueDate: "2030-06-01T00:00:00.000Z",
      lineItems: [{ description: "Conference", rate: 300, quantity: 1.5 }],
    });
    await post(
      "billing/" + invoice.id + "/email",
      { updatedAt: invoice.updatedAt, recipient: "alex@example.invalid" },
      409,
    );
    await page.goto("/billing/" + invoice.id);
    await expect(button("Email invoice")).toBeDisabled();
    await expect(page.getByText(/Email blocked/)).toBeVisible();
    await button("Use neutral subject").click();
    await expect(page.getByRole("textbox", { name: "Email subject" })).toHaveValue(
      "A message from our office",
    );
    await page.goto("/clients/" + clientId);
    await expect(page.getByText("Shared inbox")).toBeVisible();
    const add = async (name: string, adverseParties: string[] = []) =>
      "leads/" +
      (await post("leads", { caseType: "FAMILY", name, adverseParties })).lead
        .id;
    const child = await add("Fictional Child");
    await post(child + "/convert", {}, 409);
    const other = await add("Jamie Sample");
    await post(other + "/convert", {}, 409);
    const screen = (await get(other)).screening;
    expect(screen.status).toBe("POTENTIAL");
    expect(
      (
        await api.patch("/api/v1/" + other, {
          data: { conflictStatus: "WAIVED" },
        })
      ).status(),
    ).toBe(400);
    const decision = {
      decision: "CLEAR",
      note: "Reviewed fictional records",
      version: screen.version,
    };
    await post(other + "/review", { ...decision, note: "" }, 400);
    await db.user.update({
      where: { id: user.id },
      data: { role: "PARALEGAL" },
    });
    await post(other + "/review", decision, 403);
    await db.user.update({ where: { id: user.id }, data: { role: "ADMIN" } });
    await page.goto("/" + other);
    await expect(button("Convert to client")).toBeDisabled();
    await page.getByLabel("Review decision").selectOption("CLEAR");
    await page.getByLabel("Reason for decision").fill(decision.note);
    await button("Record decision").click();
    await expect(button("Convert to client")).toBeEnabled();
    expect((await get(other)).screening.last.reviewedBy).toBe(user.id);
    const manual = await post("cases", {
      clientId,
      caseType: "FAMILY",
      title: "New case",
      opposingParties: ["Jamie Sample", "Leslie Doe"],
    });
    await post(other + "/convert", {}, 409);
    await post(other + "/review", decision, 409);
    const manualLead = await add("Leslie Doe");
    expect(
      (await get(manualLead)).screening.matches.some(
        (m: { id: string }) => m.id === manual.id,
      ),
    ).toBeTruthy();
    await post(manualLead + "/convert", {}, 409);
    const direct = await add("Taylor Fiction", ["Alex Rivera"]);
    await post(direct + "/convert", {}, 409);
    await post(
      direct + "/review",
      { ...decision, version: (await get(direct)).screening.version },
      400,
    );
    const pending = await add("Morgan Distinct");
    await db.lead.update({
      where: { id: pending.split("/")[1] },
      data: { conflictStatus: "PENDING" },
    });
    await post(pending + "/convert", {}, 409);
    await post(
      pending + "/review",
      { ...decision, version: (await get(pending)).screening.version },
      200,
    );
    await post(pending + "/convert", {});
    expect(
      (
        await request.post("/api/v1/" + other + "/review", { data: decision })
      ).status(),
    ).toBe(401);
  } finally {
    await db.auditLog.deleteMany({ where: { firmId } });
    await db.organization.delete({ where: { id: organization.id } });
    await db.$disconnect();
  }
});
