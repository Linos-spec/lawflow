import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { PDFParse } from "pdf-parse";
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
  test.setTimeout(120000);
  page.setDefaultTimeout(10000);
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
    await db.firm.update({
      where: { id: firmId },
      data: { aiAutoCreateMatter: true },
    });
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
    await expect(confirm).toBeDisabled();
    await page.getByLabel(/I checked the notice/).check();
    await page.getByLabel(/Verified all-day/).check();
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
    await page.getByLabel("Party role 2").selectOption("Child");
    await page.getByLabel("Party name 2").fill("Fictional Child");
    await page.getByLabel("Document status 2").selectOption("Received");
    const saved = page.waitForResponse((r) => r.url().endsWith("/family"));
    await button("Save checklist").click();
    expect((await saved).ok()).toBe(true);
    const plan = (await get(path)).familyPlan;
    expect(plan.parties[1].role).toBe("Child");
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
    await expect(
      page.getByRole("textbox", { name: "Email subject" }),
    ).toHaveValue("A message from our office");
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
    const manualScreen = await post(
      "conflicts/check",
      {
        name: "Alex Rivera",
        clientId,
        adverseParties: ["Jamie Sample", "Leslie Doe"],
      },
      200,
    );
    const manual = await post("cases", {
      review: { ...decision, version: manualScreen.version },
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
    const fresh = await post("clients", {
      name: "Avery North",
      aliases: ["Alexis Conrad"],
    });
    expect(fresh).toMatchObject({
      permitEmail: false,
      permitText: false,
      permitVoicemail: false,
    });
    const updated = await api.put("/api/v1/clients/" + fresh.id, {
      data: { email: "new@example.invalid" },
    });
    expect((await updated.json()).data.permitEmail).toBe(false);
    for (const name of ["Jamie Sampl", "Alexis Conrad"]) {
      expect((await post("conflicts/check", { name }, 200)).status).toBe(
        "POTENTIAL",
      );
    }
    const proposal = {
      clientId: fresh.id,
      caseType: "FAMILY",
      title: "Manual case",
      opposingParties: ["Alex Rivera"],
    };
    await post("cases", proposal, 409);
    const detected = await post(
      "conflicts/check",
      {
        name: fresh.name,
        clientId: fresh.id,
        adverseParties: proposal.opposingParties,
      },
      200,
    );
    expect(detected.status).toBe("CONFLICT");
    await post(
      "cases",
      { ...proposal, review: { ...decision, version: detected.version } },
      409,
    );
    await post(
      "cases",
      {
        ...proposal,
        opposingParties: ["Alex Rivera", "Jamie Sample"],
        review: { ...decision, version: detected.version, decision: "WAIVED" },
      },
      409,
    );
    const batch = await post(
      "cases/import",
      {
        rows: [
          {
            matterName: "Custody",
            clientName: "Drew Cole",
            opposingParties: "Alex Rivera",
          },
        ],
      },
      200,
    );
    expect(batch.counts.skipped).toBe(1);
    const multi = await post("leads", {
      name: "Sky Parker",
      caseType: "FAMILY",
      importantDates:
        "Hearing May 18 at 9am, disclosure due May 8, trial June 4",
    });
    const second = (await post("leads/" + multi.lead.id + "/convert", {}))
      .matter;
    const route = "cases/" + second.id;
    const existing = await post("deadlines", {
      caseId: second.id,
      title: "Parenting hearing",
      dueDate: "2030-05-18",
    });
    const pendingReview = await get(route);
    await post(
      route + "/family",
      {
        action: "assign",
        owner: "other-firm",
        index: 2,
        updatedAt: pendingReview.updatedAt,
      },
      400,
    );
    await post(
      route + "/family",
      {
        action: "assign",
        owner: user.id,
        index: 2,
        updatedAt: pendingReview.updatedAt,
      },
      200,
    );
    expect((await get(route)).hearingOwners).toEqual([
      user.id,
      user.id,
      user.id,
    ]);
    const confirmation = {
      reconciled: true,
      action: "confirm",
      date: "2030-05-18",
      time: "09:00",
      zone: "America/Toronto",
      location: "Room 3",
      remind: "2030-05-17",
      title: "Parenting hearing",
      updatedAt: (await get(route)).updatedAt,
    };
    await post(route + "/family", confirmation, 409);
    await post(route + "/family", { ...confirmation, link: existing.id }, 200);
    const after = await get(route);
    expect(after.deadlines).toHaveLength(1);
    const feed = await post("firm/calendar-feed", {}, 200);
    const ics = await (await request.get(new URL(feed.url).pathname)).text();
    expect(ics).toContain("DTSTART;TZID=America/Toronto:20300518T090000");
    expect(ics).not.toContain("Room 3");
    expect(after.deadlines[0].eventLocation).toBe("Room 3");
    expect(after.deadlines[0].notes).toContain("09:00 America/Toronto");
    expect(after.hearingReview).toBe("disclosure due May 8\ntrial June 4");
    await post(
      "deadlines",
      { caseId: second.id, title: "Court hearing", dueDate: "2030-05-18" },
      409,
    );
    await post(
      route + "/family",
      {
        action: "dismiss",
        reconciled: true,
        reason: "Court withdrew the notice",
        updatedAt: after.updatedAt,
      },
      200,
    );
    expect((await get(route)).hearingReview).toBe("trial June 4");
    const upload = await api.post("/api/v1/documents", {
      multipart: {
        caseId,
        clientId,
        file: {
          name: "parenting-plan.txt",
          mimeType: "text/plain",
          buffer: Buffer.from("Fictional parenting plan"),
        },
      },
    });
    expect(upload.ok()).toBeTruthy();
    const firstLink = await post(path + "/portal", {}, 200);
    await page.goto("/cases/" + caseId);
    await page.getByText(/People and documents/).click();
    await page
      .getByLabel("Safe portal handoff")
      .selectOption("Access confirmed");
    await expect(
      page.getByLabel("Evidence file 4").locator("option"),
    ).toHaveCount(2);
    await page.getByLabel("Evidence file 4").selectOption({ index: 1 });
    await page.getByLabel("Reviewer 4").selectOption(user.id);
    await page.getByLabel("Follow-up date 4").fill("2030-04-01");
    const entries = [
      "Support due",
      "Support paid",
      "Court order",
      "Parenting exchange",
      "Asset",
      "Holiday",
    ];
    for (const [i, kind] of entries.entries()) {
      await button("Add family record").click();
      const group = page.getByRole("group", {
        name: "Record " + (i + 1),
        exact: true,
      });
      await group.getByLabel("Record type").selectOption(kind);
      await group.getByLabel("Record title").fill("Sample " + kind);
      await group.locator('input[type="date"]').first().fill("2030-05-01");
      if ([0, 1, 4].includes(i))
        await group.getByLabel("Amount").fill(i === 1 ? "150" : "450");
      if (i === 3)
        await group.getByLabel("Frequency").selectOption("Every two weeks");
    }
    await page.getByLabel("As of", { exact: true }).fill("2030-05-31");
    await page.getByLabel("Schedule month").fill("2030-05");
    await expect(page.getByText("Support balance · 300.00")).toBeVisible();
    await expect(page.getByText(/Resolve overlap/).first()).toBeVisible();
    await expect(
      page
        .locator("p")
        .filter({ hasText: /2030-05-15 · Sample Parenting exchange/ }),
    ).toBeVisible();
    await page
      .getByLabel("Holidays and vacations override", { exact: false })
      .check();
    await expect(
      page
        .locator("strong")
        .filter({ hasText: "Special date takes precedence" }),
    ).toBeVisible();
    await page.getByLabel("Draft type").selectOption("Financial statement");
    await page
      .getByLabel("Firm-approved clauses")
      .fill("Synthetic local clause");
    for (const format of ["Word", "PDF"]) {
      const wait = page.waitForEvent("download", { timeout: 10000 });
      await button("Financial statement · " + format).click();
      const file = await (await wait).path();
      if (format === "Word") {
        const xml = execFileSync("unzip", ["-p", file, "word/document.xml"], {
          encoding: "utf8",
        });
        expect(xml).toContain("Synthetic local clause");
        expect(xml).toContain("300.00");
      } else {
        const reader = new PDFParse({
          data: new Uint8Array(await readFile(file)),
        });
        const content = await reader.getText();
        expect(content.text).toContain("Synthetic local clause");
        expect(content.text).toContain("300.00");
        await reader.destroy();
      }
    }
    const download = page.waitForEvent("download");
    await button("Financial statement").click();
    expect((await download).suggestedFilename()).toBe(
      "Financial statement.txt",
    );
    const write = page.waitForResponse((r) => r.url().endsWith("/family"));
    await button("Save checklist").click();
    expect((await write).ok()).toBeTruthy();
    const snapshot = (await get(path)).familyPlan;
    expect(snapshot.records).toHaveLength(6);
    expect(snapshot.documents[3]).toMatchObject({
      status: "Received",
      reviewer: user.id,
      due: "2030-04-01",
      versionId: expect.any(String),
    });
    expect(snapshot.handoff).toBe("Access confirmed");
    expect(
      await db.task.count({
        where: { caseId, firmId, stepKey: "family-followup", status: "TODO" },
      }),
    ).toBe(2);
    await page.setViewportSize({ width: 1280, height: 960 });
    await test.step("Removing or replacing a destination revokes permission", async () => {
      const target = await post("clients", {
        name: "Dale Rowan",
        email: "old@example.invalid",
        phone: "5550123",
        preferredContactMethod: "EMAIL",
        permitEmail: true,
        permitText: true,
        permitVoicemail: true,
      });
      for (const email of ["changed@example.invalid", ""]) {
        await page.goto("/clients/" + target.id + "/edit");
        await page.getByPlaceholder("client@email.com").fill(email);
        await page.locator('input[type="tel"]').fill("");
        await button("Save changes").click();
        await page.waitForURL("**/clients/" + target.id);
        expect(await get("clients/" + target.id)).toMatchObject({
          email: email || null,
          phone: null,
          permitEmail: false,
          permitText: false,
          permitVoicemail: false,
        });
      }
    });
    await test.step("Hold and authorize changed opposing parties", async () => {
      await page.goto("/" + path);
      await page.getByText(/People and documents/).click();
      await button("Add related person").click();
      await page.getByLabel("Party role 3").selectOption("Opposing party");
      await page.getByLabel("Party name 3").fill("Avery North");
      await button("Save checklist").click();
      await expect(
        page.getByText("Changes held for conflict review"),
      ).toBeVisible();
      expect((await get(path)).opposingParties).toEqual(["Jamie Sample"]);
      expect((await get("overview")).pendingChanges).toHaveLength(1);
      await page.reload();
      await button("Load proposal for screening").click();
      await button("Save checklist").click();
      await page
        .getByRole("combobox", { name: "Party decision" })
        .selectOption("WAIVED");
      await page
        .getByLabel("Reason for party decision")
        .fill("Fictional waiver recorded by reviewer");
      const approved = page.waitForResponse((r) => r.url().endsWith("/family"));
      await button("Save checklist").click();
      expect((await approved).status()).toBe(200);
      expect((await get("overview")).pendingChanges).toHaveLength(0);
      expect((await get(path)).opposingParties).toEqual([
        "Jamie Sample",
        "Avery North",
      ]);
      expect(
        await db.auditLog.count({
          where: { firmId, entityId: caseId, action: "family.party.review" },
        }),
      ).toBeGreaterThan(0);
    });
    await test.step("A new version reopens review and retains prior sign-off", async () => {
      const now = await get(path);
      const review = now.familyPlan;
      review.documents[3].status = "Reviewed";
      review.records[2].done = true;
      await post(
        path + "/family",
        { action: "save", updatedAt: now.updatedAt, plan: review },
        200,
      );
      expect(
        await db.task.count({
          where: { caseId, stepKey: "family-followup", status: "DONE" },
        }),
      ).toBe(2);
      const rev = await api.post(
        "/api/v1/documents/" + review.documents[3].documentId + "/versions",
        {
          multipart: {
            file: {
              name: "revised.txt",
              mimeType: "text/plain",
              buffer: Buffer.from("New terms"),
            },
          },
        },
      );
      expect(rev.status()).toBe(201);
      const entry = (await get(path)).familyPlan.documents[3];
      expect(entry.status).toBe("Received");
      expect(entry.reviewHistory[0].status).toBe("Reviewed");
      expect(
        await db.task.count({
          where: { caseId, stepKey: "family-followup", status: "TODO" },
        }),
      ).toBe(1);
      await api.delete("/api/v1/" + path + "/portal");
      expect((await get(path)).portalActive).toBe(false);
    });
    await test.step("Time, reminder, stable feed ID and calendar privacy", async () => {
      await page.goto("/" + route + "#deadlines");
      await page.getByText("Manage event").first().click();
      const form = page
        .locator("form")
        .filter({ has: button("Apply event change") });
      await form
        .getByRole("combobox", { name: "Action" })
        .selectOption("Adjourn");
      await form.getByLabel("Reason").fill("New notice");
      await form.getByLabel("New date").fill("2030-05-25");
      await form.getByLabel("Local time").fill("10:00");
      const moved = page.waitForResponse((r) =>
        r.url().endsWith("/deadlines/" + existing.id),
      );
      await button("Apply event change").click();
      expect((await moved).ok()).toBeTruthy();
      const event = (await get(route)).deadlines[0];
      expect(event.id).toBe(existing.id);
      expect(event.revisions[0].previousDate).toContain("2030-05-18");
      const prep = await db.task.findFirstOrThrow({
        where: { reminderFor: existing.id },
      });
      expect(prep.dueDate?.toISOString()).toContain("2030-05-24");
      const privacy = await api.patch("/api/v1/firm/calendar-feed", {
        data: { privateCalendar: true },
      });
      expect(privacy.ok()).toBeTruthy();
      const current = await (
        await request.get(new URL(feed.url).pathname)
      ).text();
      expect(current).toContain("20300525T100000");
      expect(current).not.toContain("20300518T090000");
      expect(current).not.toContain("Sky Parker");
      expect(current).not.toContain("Parenting hearing");
      const cancel = await api.patch("/api/v1/deadlines/" + existing.id, {
        data: {
          action: "Cancel",
          reason: "Hearing withdrawn",
          updatedAt: event.updatedAt,
        },
      });
      expect(cancel.ok()).toBeTruthy();
      expect(
        (await db.task.findUniqueOrThrow({ where: { id: prep.id } })).status,
      ).toBe("CANCELLED");
      expect(
        await (await request.get(new URL(feed.url).pathname)).text(),
      ).not.toContain("20300525T100000");
    });
    await test.step("Natural language reports remain separate", async () => {
      const reported = await post("leads", {
        caseType: "FAMILY",
        name: "Quinn Xavier",
        importantDates:
          "Hearing May 18 at 9 am. File financial disclosure by May 8. Trial begins June 4.",
      });
      const case2 = (await post("leads/" + reported.lead.id + "/convert", {}))
        .matter.id;
      const target = "cases/" + case2;
      expect(
        (await get("overview")).hearingReviews.find(
          (r: { id: string }) => r.id === case2,
        ).count,
      ).toBe(3);
      const input = {
        action: "confirm",
        date: "2030-05-18",
        title: "Hearing",
        updatedAt: (await get(target)).updatedAt,
      };
      await post(target + "/family", input, 400);
      await post(target + "/family", { ...input, reconciled: true }, 400);
      await post(
        target + "/family",
        { ...input, reconciled: true, time: "09:00", zone: "America/Toronto" },
        200,
      );
      expect((await get(target)).hearingReview).toContain(
        "Trial begins June 4",
      );
    });

    await test.step("Repeat consultation and ongoing representation", async () => {
      const waitFile = async (name: string, format = "Word") => {
        const next = page.waitForEvent("download", { timeout: 12000 });
        await button(name + " · " + format).click();
        const f = await (await next).path();
        if (format === "Word")
          return execFileSync("unzip", ["-p", f, "word/document.xml"], {
            encoding: "utf8",
          }).replace(/<[^>]+>/g, " ");
        const pdf = new PDFParse({ data: new Uint8Array(await readFile(f)) });
        try {
          return (await pdf.getText()).text;
        } finally {
          await pdf.destroy();
        }
      };

      const active = await post(path + "/portal", {}, 200);
      expect(active.portalUrl).not.toBe(firstLink.portalUrl);
      const portal =
        "/api/public/portal/" +
        new URL(active.portalUrl).pathname.split("/").pop();
      expect(
        (
          await request.post(portal, {
            data: { message: "PRIVATE marker: I moved to a safe house." },
          })
        ).status(),
      ).toBe(201);
      const reopened = await get(path);
      const plan = reopened.familyPlan;
      expect(plan.handoff).toBe("Awaiting client");
      expect(plan.handoffAt).toBeUndefined();
      expect(plan.handoffHistory.at(-1).status).toBe("Access confirmed");
      const one = {
        kind: "Case event",
        title: "Internal strategy",
        amount: "",
        repeat: "Once",
        date: "2030-04-05",
        until: "",
        details: "INTERNALMARKER settlement fallback",
        done: false,
      };
      plan.parties.push({ role: "Child", name: "Younger Sibling" });
      plan.records.push(
        one,
        {
          ...one,
          kind: "Income",
          title: "March income",
          amount: "2000",
          date: "2030-03-05",
        },
        {
          ...one,
          kind: "Parenting exchange",
          date: "2030-05-15",
          title: "Sibling visit",
          parent: "Parent B",
        },
      );
      await post(
        path + "/family",
        { action: "save", plan, updatedAt: reopened.updatedAt },
        200,
      );
      await page.goto("/" + path);
      await page.getByText(/People and documents/).click();
      await page.getByLabel("Schedule month").fill("2030-05");
      await page.getByLabel("As of", { exact: true }).fill("2030-05-31");
      await page.getByLabel("Period from").fill("2030-04-01");
      const record = (i: number) =>
        page.getByRole("group", { name: "Record " + i, exact: true });
      await record(4)
        .getByLabel("Applies to")
        .selectOption({ label: "Fictional Child" });
      await record(9)
        .getByLabel("Applies to")
        .selectOption({ label: "Younger Sibling" });
      const schedule = await waitFile("Parenting schedule");
      expect(schedule).toContain("Child 2");
      expect(schedule).not.toMatch(
        /Resolve overlap|INTERNALMARKER|Younger Sibling/,
      );
      for (const name of [
        "Financial statement",
        "Parenting plan",
        "Settlement proposal",
      ]) {
        await page.getByLabel("Draft type").selectOption(name);
        await page
          .getByLabel("Firm-approved clauses")
          .fill("Keep across sections");
        for (const format of ["Word", "PDF"]) {
          const text = await waitFile(name, format);
          expect(text).toContain("Alex Rivera");
          expect(text).toContain("Jamie Sample");
          expect(text).toContain("Keep across sections");
          expect(text).not.toMatch(
            /INTERNALMARKER|March income|Internal strategy|Younger Sibling/,
          );
        }
      }
      const preview = page.getByLabel(
        "Preview and redact Settlement proposal body",
      );
      await preview.fill("Only the redacted version");
      expect(await waitFile("Settlement proposal")).not.toContain(
        "Jamie Sample",
      );
      await page
        .getByLabel("Settlement proposal export audience")
        .selectOption("staff");
      expect(await waitFile("Settlement proposal")).toContain("INTERNALMARKER");
      const tab = async (name: string) => {
        if (await page.getByLabel("Case section").isVisible())
          await page
            .getByLabel("Case section")
            .selectOption(name.toLowerCase());
        else await button(name).click();
      };
      // Chrome throttles a burst of ten consecutive downloads.
      await new Promise((resolve) => setTimeout(resolve, 1200));
      await tab("Activity");

      for (const format of ["Word", "PDF"])
        expect(await waitFile("Matter chronology", format)).not.toMatch(
          /safe house|INTERNALMARKER|Internal strategy/,
        );
      await page
        .getByLabel("Matter chronology export audience")
        .selectOption("staff");
      expect(await waitFile("Matter chronology")).toContain("safe house");
      await tab("Overview");
      await expect(page.getByLabel("Firm-approved clauses")).toHaveValue(
        "Keep across sections",
      );
      const written = page.waitForResponse((r) => r.url().endsWith("/family"));
      await button("Save checklist").click();
      expect((await written).ok()).toBeTruthy();
      const saved = (await get(path)).familyPlan;
      expect(saved.records[3].childId).toBeTruthy();
      expect(saved.records[3].childId).not.toBe(saved.records[8].childId);
    });
    await test.step("Reconcile each candidate and reuse existing preparation", async () => {
      const lead = await post("leads", {
        caseType: "FAMILY",
        name: "Lou Winter",
        importantDates:
          "Hearing on July 10 at 9 am with disclosure due July 3 and submissions by July 8. Hearing July 10 at 9 am.",
      });
      const ref =
        "cases/" +
        (await post("leads/" + lead.lead.id + "/convert", {})).matter.id;
      const args = {
        action: "confirm",
        title: "Hearing",
        time: "09:00",
        zone: "America/Toronto",
        reconciled: true,
        date: "2030-07-10",
        remind: "2030-07-09",
      };
      await post(
        ref + "/family",
        { ...args, updatedAt: (await get(ref)).updatedAt },
        200,
      );
      const current = await get(ref);
      expect(current.hearingReview.split("\n")).toHaveLength(3);
      const link = current.deadlines[0].id;
      await post(
        ref + "/family",
        { ...args, link, updatedAt: current.updatedAt },
        409,
      );
      await post(
        ref + "/family",
        { ...args, link, index: 2, updatedAt: current.updatedAt },
        200,
      );
      expect(await db.task.count({ where: { reminderFor: link } })).toBe(1);
      expect((await get(ref)).hearingReview.split("\n")).toHaveLength(2);
    });
    page.setDefaultTimeout(8000);
    await page.goto("/cases/new");
    await button("New client").click();
    await page.getByPlaceholder(/Full legal name/).fill("Robin Wood");
    const opponent = page.getByLabel("Opposing parties", { exact: true });
    await opponent.fill("Alex Rivera");
    await button("Run check").click();
    await expect(page.getByLabel("Review decision")).toBeVisible();
    await button("Next").click();
    await expect(opponent).toBeVisible();
    await opponent.fill("Zara White");
    await button("Run check").click();
    await expect(
      page.getByText("No conflicts found", { exact: true }),
    ).toBeVisible();
    await button("Next").click();
    await page.getByPlaceholder(/Martinez v/).fill("Manual fictional matter");
    for (let i = 0; i < 3; i++) await button("Next").click();
    const created = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/v1/cases") && r.request().method() === "POST",
    );
    await button("Create case").click();
    const opened = await created;
    expect(opened.status()).toBe(201);
    const openedId = (await opened.json()).data.id;
    await page.waitForURL("**/cases/" + openedId);
    expect((await get("cases/" + openedId)).client.permitEmail).toBe(false);
    await page.goto("/consult/" + firm.publicId);
    await page.getByPlaceholder("Jane Doe").fill("Safe Applicant");
    await page.getByLabel(/I will contact the office/).check();
    await next();
    await button("Family Law").click();
    await next();
    await button("Child custody").click();
    await next();
    await page.getByPlaceholder(/Share as much/).fill("Fictional intake");
    await next();
    await next();
    await page.getByRole("checkbox").check();
    const receipt = page.waitForResponse((r) =>
      r.url().endsWith("/api/public/leads"),
    );
    await button("Submit request").click();
    const safeId = (await (await receipt).json()).data.leadId;
    expect(await get("leads/" + safeId)).toMatchObject({
      phone: null,
      email: null,
      preferredContactMethod: "PORTAL",
      contactSafety: { permitEmail: false },
    });
    await expect(
      page.getByText(/Please contact the office yourself/),
    ).toBeVisible();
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
