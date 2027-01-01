import sharp from "sharp";
import { invoiceMessage } from "../src/lib/invoice-email";
import { writeFile } from "node:fs/promises";
import { PDFParse } from "pdf-parse";
import { POLICY_VERSION } from "../src/lib/policies";
import { hotp } from "../src/lib/mfa";
import { createServer } from "node:http";
import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { SMTPServer } from "smtp-server";
import { randomUUID } from "node:crypto";
import { hash } from "bcryptjs";

async function readInvoicePdf(raw: string, number: string, sample: string) {
  const parts = raw
    .split(/\r?\n--[^\r\n]+\r?\n/)
    .filter((part) => /^Content-Type: application\/pdf\b/im.test(part));
  expect(parts).toHaveLength(1);
  const [headers, payload] = parts[0].split(/\r?\n\r?\n/);
  expect(headers).toMatch(/Content-Disposition: attachment/i);
  expect(/filename="?([^";\s]+)/i.exec(headers)?.[1]).toBe(
    "Invoice-" + number + ".pdf",
  );
  expect(headers).toMatch(/Content-Transfer-Encoding: base64/i);
  const buffer = Buffer.from(payload, "base64");
  expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
  if (process.env.WORKSPACE_SHOTS)
    await writeFile("../" + sample + ".pdf", buffer);
  const pdf = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const { text, total } = await pdf.getText();
    for (const item of [
      number,
      "Example & Partners",
      ...(number === "TEST-1042"
        ? ["Jordan Ellis", "no payment required", "$500.00"]
        : ["Sample <Client>", "Apr 2, 2030"]),
      "Balance due",
      "firm@example.invalid",
      "555-0101",
      "12 Example Road",
      "example.invalid/office",
      "Payment instructions",
      "Include the invoice number",
    ])
      expect(text).toContain(item);
    expect(text).not.toMatch(
      /Internal only|Private case notes|Test lease|client@example.invalid/,
    );
    return { text, total };
  } finally {
    await pdf.destroy();
  }
}

test("Firm workflows from intake to payment and invoice email", async ({
  page,
  request,
}) => {
  test.setTimeout(150000);
  expect(process.env.LEGAL_TEST_DATABASE).toBe("isolated");
  expect(new URL(process.env.DATABASE_URL!).hostname).toBe("127.0.0.1");
  const messages: { to: string[]; body: string; raw: string }[] = [];
  let reject = false;
  const smtp = new SMTPServer({
    disabledCommands: ["STARTTLS"],
    allowInsecureAuth: true,
    authMethods: ["PLAIN", "LOGIN"],
    disableReverseLookup: true,
    onAuth(auth, _, cb) {
      cb(null, { user: auth.username });
    },
    onData(stream, session, cb) {
      let body = "";
      stream.on("data", (chunk) => (body += chunk.toString()));
      stream.on("end", () => {
        if (reject) return cb(new Error("Test refusal"));
        messages.push({
          raw: body,
          body: body.replace(/=\r?\n/g, ""),
          to: session.envelope.rcptTo.map((r) => r.address),
        });
        cb();
      });
    },
  });
  await new Promise<void>((resolve, reject) => {
    smtp.once("error", reject);
    smtp.listen(25316, "127.0.0.1", resolve);
  });
  const courier = createServer((req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/api/auth/login")
      return res.end(
        JSON.stringify({ accessToken: "test-only", customerId: "demo" }),
      );
    if (
      req.headers.authorization !== "Bearer test-only" ||
      !req.url?.startsWith("/api/deliveries")
    ) {
      res.writeHead(400);
      res.end();
      return;
    }
    res.end(
      JSON.stringify({
        id: "sample-1",
        trackingNumber: "TEST-01",
        status: req.method === "POST" ? "Submitted" : "InTransit",
        priority: "Standard",
        serviceLevel: "Routine",
      }),
    );
  });
  await new Promise<void>((resolve) =>
    courier.listen(25317, "127.0.0.1", resolve),
  );
  const db = new PrismaClient();
  const email = "workflow-operator@example.invalid",
    password = randomUUID();
  const org = await db.organization.create({ data: { name: "Workflow QA" } });
  const api = page.request;
  async function call(
    path: string,
    method = "GET",
    data?: object,
    status?: number,
  ) {
    const response = await api.fetch("/api/v1/" + path, { method, data });
    expect(response.status(), method + " " + path.split("/")[0]).toBe(
      status ?? (method === "POST" ? 201 : 200),
    );
    return (await response.json()).data;
  }
  try {
    const firm = await db.firm.create({
      data: {
        name: "Example & Partners",
        email: "firm@example.invalid",
        organizationId: org.id,
        termsAcceptedByEmail: email,
        trialEndsAt: new Date(Date.now() + 864000000),
      },
    });
    const firmId = firm.id;
    const actor = await db.user.create({
      data: {
        email,
        name: "Example Lawyer",
        role: "ADMIN",
        firmId,
        organizationId: org.id,
        hashedPassword: await hash(password, 10),
      },
    });
    await page.goto("/login");
    await page.locator("#email").fill(email);
    await page.locator("#password").fill(password);
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page.locator(".case-ring")).toBeVisible({ timeout: 12000 });
    await test.step("Profile, firm and team", async () => {
      await call("me", "PATCH", { name: "Test Lawyer" });
      expect((await call("me")).name).toBe("Test Lawyer");
      await call("firm", "PATCH", {
        phone: "555-0101",
        address: "12 Example Road",
        website: "https://example.invalid/office",
        aiAutoCreateMatter: true,
      });
      expect((await call("firm")).phone).toBe("555-0101");
      await call(
        "firm",
        "PATCH",
        { invoiceLogo: "data:image/png;base64,AAAA" },
        400,
      );
      await page.goto("/settings?tab=firm");
      await expect(page.locator('input[type="tel"]')).toHaveValue("555-0101");
      const logo = await sharp({
        create: { width: 800, height: 300, channels: 3, background: "#102640" },
      })
        .png()
        .toBuffer();
      await page.locator("#invoice-logo").setInputFiles({
        name: "sample.png",
        mimeType: "image/png",
        buffer: logo,
      });
      await expect(page.getByAltText("Invoice logo preview")).toBeVisible();
      await page
        .locator("#payment-instructions")
        .fill("Include the invoice number\nAsk our team <billing>.");
      await call(
        "firm",
        "PATCH",
        { invoiceEmailSubject: "Hi\nBcc: bad@example.invalid" },
        400,
      );
      await call(
        "firm",
        "PATCH",
        { invoiceEmailMessage: "x".repeat(4001) },
        400,
      );
      await page
        .getByLabel("Default email subject")
        .fill("Statement {invoiceNumber} / ");
      await page
        .getByRole("button", { name: "Invoice amount", exact: true })
        .click();
      await expect(page.getByLabel("Default email subject")).toHaveValue(
        "Statement {invoiceNumber} / {invoiceAmount}",
      );
      await page
        .getByLabel("Default message (optional)")
        .fill(
          "Please review {invoiceNumber}\nThank you <team>\nDear {clientName} - due {dueDate} - ",
        );
      await page
        .getByRole("button", { name: "Firm name", exact: true })
        .click();
      await test.step("Unsaved branding, email and PDF preview, test delivery and retry", async () => {
        const endpoint = "/api/v1/firm/test-invoice";
        const sample = {
          action: "send",
          confirmAccount: email,
          branding: {
            name: firm.name,
            email: firm.email,
            phone: "",
            address: "",
            website: "",
            paymentInstructions: "",
            invoiceLogo: "",
          },
        };
        expect((await request.post(endpoint, { data: sample })).status()).toBe(
          401,
        );
        for (const [data, status] of [
          [{ ...sample, confirmAccount: "another@example.invalid" }, 409],
          [{ ...sample, to: "another@example.invalid" }, 400],
          [
            {
              ...sample,
              branding: {
                ...sample.branding,
                invoiceLogo: "data:image/png;base64,AAAA",
              },
            },
            400,
          ],
        ] as const)
          expect((await api.post(endpoint, { data })).status()).toBe(status);
        await expect(
          page.getByRole("button", { name: "Send Test Invoice" }),
        ).toBeVisible();
        const dialog = page.getByRole("dialog", { name: "Invoice preview" });
        await page.getByRole("button", { name: "Preview Invoice" }).click();
        await expect(dialog).toBeVisible({ timeout: 15000 });
        await expect(dialog).toContainText("Statement TEST-1042 / $625.00");
        const frame = dialog.frameLocator("iframe");
        await expect(frame.locator("body")).toContainText(
          "Please review TEST-1042",
        );
        await expect(frame.locator("body")).toContainText(
          "Ask our team <billing>.",
        );
        await expect(frame.locator("body")).toContainText("$500.00");
        await expect(frame.getByAltText("Firm logo")).toBeVisible();
        await expect(dialog).toContainText(email);
        if (process.env.WORKSPACE_SHOTS)
          await page.screenshot({ path: "../preview-email.png" });
        await page.setViewportSize({ width: 360, height: 800 });
        await dialog.getByRole("button", { name: "PDF", exact: true }).click();
        await expect(
          dialog.getByAltText("Sample invoice page 1"),
        ).toBeVisible();
        expect(
          await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        ).toBe(true);
        if (process.env.WORKSPACE_SHOTS)
          await page.screenshot({ path: "../preview-mobile.png" });
        const downloadPromise = page.waitForEvent("download");
        await dialog.getByText("Download PDF").click();
        const file = await downloadPromise;
        expect(file.suggestedFilename()).toBe("Invoice-TEST-1042.pdf");
        expect(await file.failure()).toBeNull();
        expect(messages).toHaveLength(0);
        reject = true;
        await dialog.getByRole("button", { name: "Send Test Invoice" }).click();
        await expect(dialog.getByRole("alert")).toBeVisible();
        reject = false;
        await dialog.getByRole("button", { name: "Send Test Invoice" }).click();
        await expect(dialog.getByRole("status")).toContainText(email);
        expect(messages).toHaveLength(1);
        const mail = messages.shift()!;
        expect(mail.to).toEqual([email]);
        expect(mail.raw).toContain("Content-ID: <invoice-logo@linoscore.com>");
        expect(mail.body).toContain("Ask our team &lt;billing&gt;");
        expect(mail.body).toContain(
          "Please review TEST-1042<br>Thank you &lt;team&gt;",
        );
        expect(mail.body).toContain("Dear Jordan Ellis");
        expect(mail.body).toContain(" - Example &amp; Partners");
        expect(mail.body).not.toContain("{dueDate}");
        await readInvoicePdf(mail.raw, "TEST-1042", "Invoice-test");
        expect((await api.post(endpoint, { data: sample })).status()).toBe(429);
        expect(messages).toHaveLength(0);
        expect(await db.billingRecord.count({ where: { firmId } })).toBe(0);
        expect(await db.client.count({ where: { firmId } })).toBe(0);
        const unchanged = await db.firm.findUniqueOrThrow({
          where: { id: firmId },
        });
        expect(unchanged.invoiceCounter).toBe(firm.invoiceCounter);
        expect(unchanged.invoiceLogo).toBeNull();
        expect(unchanged.invoiceEmailSubject).toBeNull();
        expect(unchanged.invoiceEmailMessage).toBeNull();
        expect(unchanged.paymentInstructions).toBeNull();
        await dialog.getByRole("button", { name: "Close preview" }).click();
        await page.setViewportSize({ width: 1280, height: 800 });
      });
      await page.getByRole("button", { name: "Save Changes" }).click();
      await expect(page.getByText("Firm details saved")).toBeVisible();
      expect((await call("firm")).invoiceLogo).toMatch(/^data:image\/png/);
      await call("firm/users");
      await call("subscription");
      for (const option of ["checkout", "portal"]) {
        expect(
          (await call("subscription/" + option, "POST", {}, 200)).notConfigured,
        ).toBe(true);
      }
      await call("ai-employee/board");
    });
    await test.step("Create and convert a lead once", async () => {
      const { lead } = await call("leads", "POST", {
        name: "Fictional Prospect",
        email: "prospect@example.invalid",
        caseType: "CIVIL",
        description: "Review a sample lease",
      });
      const intakePath = "intake/" + lead.id;
      await call(intakePath, "PATCH", {
        action: "assign",
        assignedToId: actor.id,
      });
      await call(intakePath, "PATCH", {
        action: "note",
        note: "Synthetic review",
      });
      await call(intakePath, "PATCH", {
        action: "status",
        toStatus: "QUALIFIED",
      });
      const conversions = await Promise.all(
        [1, 2].map(() =>
          api.post("/api/v1/leads/" + lead.id + "/convert", { data: {} }),
        ),
      );
      expect(conversions.map((r) => r.status()).sort()).toEqual([201, 409]);
      expect((await call(intakePath)).lead.intakeStatus).toBe("CONVERTED");
      expect(
        await db.client.count({
          where: { firmId, name: "Fictional Prospect" },
        }),
      ).toBe(1);
      await call("leads/" + lead.id + "/convert", "POST", {}, 409);
      await call("intake");
      await call("leads");
    });
    const recipient = "client@example.invalid";
    const client = await call("clients", "POST", {
      name: "Sample <Client>",
      permitEmail: true,
      email: recipient,
    });
    await call("clients/" + client.id, "PUT", {
      name: client.name,
      email: recipient,
      phone: "555-0111",
    });
    expect((await call("clients/" + client.id)).phone).toBe("555-0111");
    const matter = await call("cases", "POST", {
      title: "Test lease",
      clientId: client.id,
      caseType: "CIVIL",
      responsibleAttorneyId: actor.id,
    });
    const caseId = matter.id,
      c = "cases/" + caseId;
    await test.step("Matter, assignment, deadlines, tasks and dashboard", async () => {
      await call(c, "PATCH", { status: "ACTIVE", notes: "Private case notes" });
      expect((await call(c)).status).toBe("ACTIVE");
      await call(
        "deadlines",
        "POST",
        { caseId, title: "Hearing", dueDate: "not-a-date" },
        400,
      );
      await call(
        "deadlines",
        "POST",
        { caseId: "unknown", title: "Review", dueDate: "2030-04-01" },
        404,
      );
      const due = await call("deadlines", "POST", {
        caseId,
        title: "File response",
        dueDate: "2030-04-02",
      });
      expect(due.dueDate).toContain("2030-04-02");
      const task = await call(c + "/tasks", "POST", {
        title: "Review draft",
        assigneeId: actor.id,
      });
      await call("tasks/" + task.id, "PATCH", { status: "DONE" });
      expect(
        (await call(c + "/tasks")).some(
          (t: { status: string }) => t.status === "DONE",
        ),
      ).toBe(true);
      await call("tasks/" + task.id, "DELETE");
      await call("overview");
      await call("clients/" + client.id + "/overview");
    });
    await test.step("File versions, download and synthetic signature", async () => {
      const upload = async (url: string, body: string) => {
        const r = await api.post("/api/v1/" + url, {
          multipart: {
            caseId,
            clientId: client.id,
            file: {
              name: "sample.txt",
              mimeType: "text/plain",
              buffer: Buffer.from(body),
            },
          },
        });
        expect(r.status()).toBe(201);
        return (await r.json()).data;
      };
      const doc = await upload("documents", "Example only. No legal effect.");
      const path = "documents/" + doc.id;
      const version = await upload(
        path + "/versions",
        "Updated example. No legal effect.",
      );
      const download = await api.get(
        "/api/v1/" + path + "/versions/" + version.id + "/download",
      );
      expect(await download.text()).toBe("Updated example. No legal effect.");
      const sig = await call(path + "/signature-request", "POST", {
        signerName: "Sample Signer",
      });
      const sign = "/api/public/sign/" + sig.token;
      expect((await request.get(sign)).ok()).toBeTruthy();
      const data = { signatureData: "Sample Signer", consent: true };
      const signatures = await Promise.all(
        [1, 2].map(() => request.post(sign, { data })),
      );
      expect(signatures.map((r) => r.status()).sort()).toEqual([200, 409]);
      expect((await request.post(sign, { data })).status()).toBe(409);
    });
    await test.step("Two-way portal messaging, PIN and revocation", async () => {
      const { portalUrl } = await call(c + "/portal", "POST", {}, 200);
      const path =
        "/api/public/portal/" + new URL(portalUrl).pathname.split("/").pop();
      await call(c + "/portal/messages", "POST", { message: "Sample update" });
      expect(await (await request.get(path)).text()).toContain("Sample update");
      expect(
        (
          await (
            await request.post(path, { data: { message: "Test reply" } })
          ).json()
        ).data.sent,
      ).toBe(true);
      expect(JSON.stringify(await call(c + "/portal/messages"))).toContain(
        "Test reply",
      );
      await call(c + "/portal", "PATCH", { pin: "4582" });
      expect((await (await request.get(path)).json()).data.requiresPin).toBe(
        true,
      );
      expect(
        await (
          await request.get(path, { headers: { "x-portal-pin": "4582" } })
        ).text(),
      ).toContain("Test reply");
      await call(c + "/portal", "DELETE");
      await call(c + "/portal", "POST", {}, 400);
      const replacement = await call(
        c + "/portal",
        "POST",
        { pin: "6328" },
        200,
      );
      expect(replacement.portalUrl).not.toBe(portalUrl);
      const renewed =
        "/api/public/portal/" +
        new URL(replacement.portalUrl).pathname.split("/").pop();
      expect((await (await request.get(renewed)).json()).data.requiresPin).toBe(
        true,
      );
      expect(
        await (
          await request.get(renewed, { headers: { "x-portal-pin": "6328" } })
        ).text(),
      ).toContain("Test reply");
      await call(c + "/portal", "DELETE");
      expect(await (await request.get(path)).text()).not.toContain(
        "Test reply",
      );
    });
    await test.step("Time billing, no double billing and payment", async () => {
      await call(c + "/time", "POST", {
        description: "Review",
        hours: 1.5,
        rate: 200,
      });
      expect((await call(c + "/time")).totals.unbilledAmount).toBe(300);
      const timed = await call(c + "/invoice", "POST", { dueInDays: 14 });
      expect(timed.totalAmount).toBe(300);
      await call(c + "/invoice", "POST", {}, 409);
      await call("billing/" + timed.id, "PATCH", { paymentStatus: "PAID" });
      expect(Number((await call("billing/" + timed.id)).paidAmount)).toBe(300);
    });
    const manual = {
      caseId,
      clientId: client.id,
      dueDate: "2030-04-02T00:00:00.000Z",
      lineItems: [{ description: "Review <draft>", rate: 100, quantity: 2 }],
      notes: "Internal only",
    };
    const rows = Array.from({ length: 201 }, (_, i) => i);
    await db.client.createMany({
      data: rows.map((i) => ({ firmId, name: "Example " + i })),
    });
    await db.case.createMany({
      data: rows.map((i) => ({
        firmId,
        clientId: client.id,
        title: "Fixture " + i,
        caseNumber: "QA-" + i,
      })),
    });
    await page.goto("/billing/new");
    await page.locator("main select").nth(0).selectOption(client.id);
    await page.locator("main select").nth(1).selectOption(caseId);
    await page.locator('main input[type="date"]').fill("2030-04-02");
    await page.getByLabel("Description for line 1").fill("Review <draft>");
    await page.getByLabel("Quantity for line 1").fill("2");
    await page.getByLabel("Rate for line 1").fill("100");
    await page.locator("main textarea").fill("Internal only");
    await page.getByRole("button", { name: "Create Invoice" }).click();
    await expect(page.locator("#invoice")).toBeVisible();
    const inv = await call(
      "billing/" + new URL(page.url()).pathname.split("/").pop(),
    );
    expect(Number(inv.totalAmount)).toBe(200);
    const path = "billing/" + inv.id + "/email";
    const data = { recipient, updatedAt: inv.updatedAt };
    const reviewPath = "billing/" + inv.id + "/test-invoice";
    const preview = { action: "preview", updatedAt: inv.updatedAt };
    const testCopy = { ...preview, action: "send", confirmAccount: email };
    const custom = {
      subject: "Your statement",
      message: "Hello <team> & friends\nThank you for your time.",
    };
    let testPdfText = "";
    await test.step("Actual invoice preview, PDF and private test copy", async () => {
      expect(
        (
          await request.post("/api/v1/" + reviewPath, { data: preview })
        ).status(),
      ).toBe(401);
      await call(
        reviewPath,
        "POST",
        { ...testCopy, confirmAccount: recipient },
        409,
      );
      await call(reviewPath, "POST", { ...testCopy, to: recipient }, 400);
      await call(
        reviewPath,
        "POST",
        { ...preview, updatedAt: "2020-01-01T00:00:00.000Z" },
        409,
      );
      await call(reviewPath, "POST", { ...testCopy, version: "stale" }, 409);
      await call("billing/unknown/test-invoice", "POST", preview, 404);
      const panel = page.getByRole("region", { name: "Review invoice" });
      await expect(panel).toContainText(email);
      for (const copy of [
        { ...custom, subject: "  " },
        { ...custom, subject: "Hi\r\nBcc: other@example.invalid" },
        { ...custom, message: "x".repeat(4001) },
        { ...custom, to: recipient },
      ]) {
        await call(reviewPath, "POST", { ...preview, copy }, 400);
        await call(path, "POST", { ...data, copy }, 400);
      }
      const subject = panel.getByLabel("Email subject");
      await expect(subject).toHaveValue(
        "Statement " + inv.invoiceNumber + " / $200.00",
      );
      await expect(panel.getByLabel("Message (optional)")).toHaveValue(
        "Please review " +
          inv.invoiceNumber +
          "\nThank you <team>\nDear Sample <Client> - due Apr 2, 2030 - Example & Partners",
      );
      await subject.fill(" ");
      await expect(panel.getByText("Preview Invoice")).toBeDisabled();
      await subject.fill(custom.subject);
      await panel.getByLabel("Message (optional)").fill(custom.message);
      if (process.env.WORKSPACE_SHOTS)
        await page.screenshot({ path: "../individual-tools.png" });
      await panel.getByRole("button", { name: "Preview Invoice" }).click();
      const dialog = page.getByRole("dialog", { name: "Invoice preview" });
      await expect(dialog).toBeVisible({ timeout: 15000 });
      await expect(dialog).toContainText(custom.subject);
      await expect(dialog).toContainText(recipient);
      await expect(dialog).toContainText(email);
      const body = dialog.frameLocator("iframe").locator("body");
      for (const item of [
        inv.invoiceNumber,
        "Hello <team> & friends",
        "Thank you for your time.",
        "Sample <Client>",
        "$200.00",
        "Review <draft>",
        "Include the invoice number",
      ])
        await expect(body).toContainText(item);
      await expect(body).not.toContainText("Internal only");
      await expect(body).not.toContainText("Private case notes");
      await page.setViewportSize({ width: 360, height: 800 });
      await dialog.getByRole("button", { name: "PDF", exact: true }).click();
      await expect(dialog.getByAltText("Invoice page 1")).toBeVisible();
      if (process.env.WORKSPACE_SHOTS)
        await page.screenshot({ path: "../individual-pdf.png" });
      const download = page.waitForEvent("download");
      await dialog.getByText("Download PDF").click();
      const file = await download;
      expect(file.suggestedFilename()).toBe(
        "Invoice-" + inv.invoiceNumber + ".pdf",
      );
      const pdf = new PDFParse({
        data: new Uint8Array(
          await (await import("node:fs/promises")).readFile(await file.path()),
        ),
      });
      try {
        testPdfText = (await pdf.getText()).text;
      } finally {
        await pdf.destroy();
      }
      expect(messages).toHaveLength(0);
      reject = true;
      await dialog.getByRole("button", { name: "Send Test Invoice" }).click();
      await expect(dialog.getByRole("alert")).toBeVisible();
      reject = false;
      await dialog.getByRole("button", { name: "Send Test Invoice" }).click();
      await expect(dialog.getByRole("status")).toContainText(email);
      await call(reviewPath, "POST", testCopy, 429);
      expect(messages).toHaveLength(1);
      const copy = messages.shift()!;
      expect(copy.to).toEqual([email]);
      expect(copy.body).not.toContain("Please review " + inv.invoiceNumber);
      // Nodemailer folds the Unicode review label across MIME encoded words.
      const header = copy.raw
        .replace(/\r\n[ \t]+/g, " ")
        .match(/^Subject: (.+)$/im)![1];
      const decoded = header
        .replace(/\?= =\?UTF-8\?Q\?/gi, "")
        .replace(/=\?UTF-8\?Q\?(.+?)\?=/gi, (_, word: string) =>
          decodeURIComponent(word.replaceAll("_", " ").replaceAll("=", "%")),
        );
      expect(decoded).toBe("[TEST] " + custom.subject + " — Internal review");
      expect(copy.body).toContain(
        "Hello &lt;team&gt; &amp; friends<br>Thank you",
      );
      expect(testPdfText).not.toContain("Thank you for your time");
      expect(testPdfText).not.toContain(custom.subject);
      expect(copy.body).toContain("Internal test copy only");
      expect(copy.body).not.toContain("Internal only");
      expect(copy.raw).toContain("Content-ID: <invoice-logo@linoscore.com>");
      const sent = await readInvoicePdf(
        copy.raw,
        inv.invoiceNumber,
        "Invoice-private-copy",
      );
      expect(sent.text).toBe(testPdfText);
      expect(await call("billing/" + inv.id)).toEqual(inv);
      await dialog.getByRole("button", { name: "Close preview" }).click();
      expect(
        await db.auditLog.count({
          where: { firmId, entityId: inv.id, action: "invoice.test.accepted" },
        }),
      ).toBe(1);
    });
    await test.step("Recipient confirmation, failure, retry, SMTP delivery and repeat prevention", async () => {
      expect((await request.post("/api/v1/" + path, { data })).status()).toBe(
        401,
      );
      await call(
        path,
        "POST",
        { ...data, recipient: "other@example.invalid" },
        409,
      );
      await call(
        path,
        "POST",
        { ...data, updatedAt: "2020-01-01T00:00:00.000Z" },
        409,
      );
      await page.setViewportSize({ width: 320, height: 830 });
      const emailButton = page.getByRole("button", {
        name: "Email invoice",
        exact: true,
      });
      await emailButton.click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toContainText(recipient);
      await expect(dialog).toContainText("PDF attachment");
      await expect(dialog.getByLabel("Email subject")).toHaveValue(
        custom.subject,
      );
      await expect(dialog.getByLabel("Message (optional)")).toHaveValue(
        custom.message,
      );
      expect(await dialog.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(
        true,
      );
      await dialog.getByText("Cancel").click();
      expect(messages).toHaveLength(0);
      await emailButton.click();
      reject = true;
      await dialog.getByText("Send invoice").click();
      await expect(dialog.getByRole("alert")).toBeVisible();
      expect(messages).toHaveLength(0);
      reject = false;
      await dialog.getByText("Send invoice").click();
      await expect(dialog).toBeHidden();
      expect(messages).toHaveLength(1);
      const mail = messages[0];
      const attachment = await readInvoicePdf(
        mail.raw,
        inv.invoiceNumber,
        "Invoice-example",
      );
      expect(attachment.total).toBe(1);
      expect(attachment.text).toBe(testPdfText);
      expect(mail.raw).toContain("Subject: " + custom.subject);
      expect(mail.body).toContain(
        "Hello &lt;team&gt; &amp; friends<br>Thank you",
      );
      expect(mail.body).not.toContain("Internal test copy only");
      expect(attachment.text).toContain("Review <draft>");
      expect(attachment.text).toContain("$200.00");
      expect(mail.raw).toContain("Content-ID: <invoice-logo@linoscore.com>");
      expect(mail.body).toContain("cid:invoice-logo@linoscore.com");
      expect(mail.body).toContain("Ask our team &lt;billing&gt;");
      expect(mail.body).toContain("12 Example Road");
      expect(mail.to).toEqual([recipient]);
      expect(mail.body).toContain(inv.invoiceNumber);
      expect(mail.body).toContain("200.00");
      expect(mail.body).toContain("Review &lt;draft&gt;");
      expect(mail.body).not.toContain("Internal only");
      expect(mail.body).not.toContain("Private case notes");
      await call(path, "POST", data, 409);
      expect(messages).toHaveLength(1);
      expect((await call("billing/" + inv.id)).paymentStatus).toBe(
        inv.paymentStatus,
      );
      expect(
        await db.auditLog.count({
          where: { firmId, entityId: inv.id, action: "invoice.email.accepted" },
        }),
      ).toBe(1);
    });
    await test.step("Concurrent sends, void invoices and client email changes", async () => {
      const another = await call("billing", "POST", {
        ...manual,
        lineItems: Array.from({ length: 42 }, (_, i) => ({
          description:
            "Résumé review " +
            (i + 1) +
            " for José García, including correspondence and supporting material",
          rate: 100,
          quantity: 2,
        })),
      });
      const url = "/api/v1/billing/" + another.id + "/email";
      const payload = { recipient, updatedAt: another.updatedAt };
      const responses = await Promise.all(
        [1, 2].map(() => api.post(url, { data: payload })),
      );
      expect(responses.map((r) => r.status()).sort()).toEqual([200, 409]);
      expect(messages).toHaveLength(2);
      const multi = await readInvoicePdf(
        messages[1].raw,
        another.invoiceNumber,
        "Invoice-multipage",
      );
      const review = await call(
        "billing/" + another.id + "/test-invoice",
        "POST",
        { ...preview, updatedAt: another.updatedAt },
        200,
      );
      expect(review.subject).toBe(
        "Statement " + another.invoiceNumber + " / $8,400.00",
      );
      for (const html of [review.html, messages[1].body])
        expect(html).toContain(
          "Dear Sample &lt;Client&gt; - due Apr 2, 2030 - Example &amp; Partners",
        );
      expect(review.html).toContain("Please review " + another.invoiceNumber);
      expect(messages[1].raw).toContain("Subject: " + review.subject);
      expect(messages[1].body).toContain(
        "Please review " + another.invoiceNumber,
      );
      expect(multi.text).not.toContain("Please review");
      expect(review.pages).toHaveLength(3);
      expect(multi.total).toBe(3);
      expect(multi.text.match(/Résumé review /g)).toHaveLength(42);
      expect(multi.text.match(/supporting material/g)).toHaveLength(42);
      expect(multi.text).toContain("Résumé review 42");
      expect(multi.text).toContain("$8,400.00");
      expect(multi.text).not.toContain(inv.invoiceNumber);
      const voided = await call("billing/" + another.id, "PATCH", {
        paymentStatus: "VOID",
      });
      await call(
        "billing/" + another.id + "/test-invoice",
        "POST",
        { ...testCopy, updatedAt: voided.updatedAt },
        409,
      );
      await call(
        "billing/" + another.id,
        "PATCH",
        { paymentStatus: "PAID" },
        409,
      );
      expect(
        (
          await api.post(url, {
            data: { recipient, updatedAt: voided.updatedAt },
          })
        ).status(),
      ).toBe(409);
      await call("firm", "PATCH", {
        invoiceLogo: null,
        paymentInstructions: null,
        invoiceEmailSubject: null,
        invoiceEmailMessage: null,
      });
      const record = await db.billingRecord.findUniqueOrThrow({
        where: { id: inv.id },
        include: { lineItems: true, firm: true, client: true },
      });
      expect(invoiceMessage(record).subject).toBe(
        "Invoice " + inv.invoiceNumber,
      );
      expect(invoiceMessage(record).text).not.toContain("Please review");
      expect(invoiceMessage(record).inlineLogo).toHaveLength(0);
      expect(invoiceMessage(record).text).toContain("contact the firm");
      expect(
        invoiceMessage({ ...record, paidAmount: record.totalAmount }).html,
      ).not.toContain("Payment instructions");
      await db.client.update({
        where: { id: client.id },
        data: { email: null },
      });
      await call(path, "POST", data, 422);
      expect((await call(reviewPath, "POST", preview, 200)).subject).toContain(
        inv.invoiceNumber,
      );
      await page.reload();
      await page
        .getByRole("button", { name: "Email invoice", exact: true })
        .click();
      await expect(
        page.getByRole("link", { name: "Edit client" }),
      ).toBeVisible();
      expect(messages).toHaveLength(2);
    });
    await test.step("Invite a teammate, change role and remove", async () => {
      const invited = await call("firm/users", "POST", {
        name: "Case Assistant",
        role: "ASSOCIATE",
        email: randomUUID() + "@example.invalid",
      });
      expect(invited.inviteSent).toBe(true);
      const token = messages
        .at(-1)
        ?.body.replace(/=3D/g, "=")
        .match(/reset-password\?token=([0-9a-f]{64})/)?.[1];
      expect(!!token).toBe(true);
      await call(
        "auth/reset-password",
        "POST",
        { token, password: randomUUID() },
        200,
      );
      expect(
        (await db.user.findUniqueOrThrow({ where: { id: invited.id } }))
          .invitationPending,
      ).toBe(false);
      await call("firm/users/" + invited.id, "PATCH", { role: "PARALEGAL" });
      await call("firm/users/" + invited.id, "DELETE");
      await call("auth/mfa");
      const setup = await call("auth/mfa", "POST", { action: "setup" }, 200);
      expect((await call("auth/mfa")).mfaEnabled).toBe(false);
      const mfaCode = hotp(setup.secret, Math.floor(Date.now() / 30000));
      const enabled = await call(
        "auth/mfa",
        "POST",
        { action: "enable", token: mfaCode },
        200,
      );
      expect(enabled.backupCodes).toHaveLength(10);
      await call("auth/mfa", "POST", { action: "setup" }, 409);
      expect((await call("auth/mfa")).mfaEnabled).toBe(true);
      await call(
        "auth/mfa",
        "POST",
        { action: "disable", token: enabled.backupCodes[0] },
        200,
      );
      expect((await call("auth/mfa")).mfaEnabled).toBe(false);
    });
    await test.step("Import, deadline calculation and calendar rotation", async () => {
      const batch = await call(
        "cases/import",
        "POST",
        {
          rows: [
            { matterName: "Imported matter", clientName: "Example Importer" },
            { matterName: "Missing client" },
          ],
        },
        200,
      );
      expect(batch.counts.imported).toBe(1);
      expect(batch.counts.skipped).toBe(1);
      const result = await call(
        "deadlines/calculate",
        "POST",
        { triggerDate: "2030-04-01", days: 1, basis: "calendar" },
        200,
      );
      expect(result.dueDate).toBe("2030-04-02");
      const feed = await call("firm/calendar-feed", "POST", {}, 200);
      const ics = new URL(feed.url).pathname;
      expect(await (await request.get(ics)).text()).toContain(
        "BEGIN:VCALENDAR",
      );
      await call("firm/calendar-feed?rotate=1", "POST", {}, 200);
      expect((await request.get(ics)).ok()).toBe(false);
    });
    await test.step("Disconnected integration states and exports", async () => {
      await call(c + "/deliveries", "POST", {}, 400);
      for (const feature of ["chat", "draft", "summarize"]) {
        const res = await api.post("/api/v1/ai/" + feature, {
          data: { caseId },
        });
        expect((await res.json()).notConfigured, feature).toBe(true);
      }
      for (const url of [
        "clients/" + client.id + "/export",
        "audit-logs/export",
        "firm/export",
      ]) {
        const r = await api.get("/api/v1/" + url);
        expect(r.ok(), url).toBe(true);
        expect((await r.body()).length).toBeGreaterThan(10);
      }
    });
    await test.step("Mock courier dispatch, tracking and disconnect", async () => {
      const pickup = {
        line1: "100 Test Street",
        city: "Demo",
        state: "TX",
        postalCode: "75001",
      };
      await call(
        "firm/delivery-connection",
        "POST",
        { email: "sender@example.invalid", password: "demo", pickup },
        200,
      );
      const job = await call(c + "/deliveries", "POST", {
        recipientName: "Sample Office",
        dropoff: pickup,
      });
      expect(job.trackingNumber).toBe("TEST-01");
      expect(
        (await call("deliveries/" + job.id + "/refresh", "POST", {}, 200))
          .status,
      ).toBe("InTransit");
      await call("firm/delivery-connection", "DELETE");
    });
    await test.step("Operator dashboard, access requests and firm records", async () => {
      for (const path of ["/api/admin/firms", "/api/admin/access-requests"])
        expect((await api.get(path)).status(), path).toBe(200);
      for (const action of ["decline", "approve"]) {
        const email = randomUUID() + "@example.invalid";
        const data = {
          email,
          name: "Example Operator",
          firmName: "Example Practice",
          acceptedTerms: true,
          policyVersion: POLICY_VERSION,
        };
        expect(
          (await request.post("/api/public/access-request", { data })).ok(),
        ).toBe(true);
        const row = await db.accessRequest.findFirstOrThrow({
          where: { email },
        });
        try {
          const url = "/api/admin/access-requests/" + row.id;
          const decisions = await Promise.all(
            [1, 2].map(() => api.patch(url, { data: { action } })),
          );
          expect(decisions.map((r) => r.status()).sort()).toEqual([200, 409]);
          const result = (await decisions.find((r) => r.ok())!.json()).data;
          if (action === "approve") {
            expect(result.inviteSent).toBe(true);
            expect(
              (await db.user.findUniqueOrThrow({ where: { email } })).firmId,
            ).toBe(result.firmId);
          } else expect(result.status).toBe("DECLINED");
        } finally {
          const reviewed = await db.accessRequest.delete({
            where: { id: row.id },
          });
          if (reviewed.firmId) {
            const child = await db.firm.findUniqueOrThrow({
              where: { id: reviewed.firmId },
            });
            await db.auditLog.deleteMany({ where: { firmId: child.id } });
            await db.organization.delete({
              where: { id: child.organizationId },
            });
          }
        }
      }
      await page.goto("/admin");
      await expect(
        page.getByRole("button", { name: "Access Requests" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Access Requests" }).click();
      await page.getByRole("button", { name: "Firms", exact: true }).click();
    });
    await call("audit-logs");
    await call("deliveries");
    await db.user.update({
      where: { id: actor.id },
      data: { role: "PARALEGAL" },
    });
    await call(reviewPath, "POST", preview, 403);
    await call(reviewPath, "POST", testCopy, 403);
    await call("firm/test-invoice", "POST", { action: "send" }, 403);
    await call(path, "POST", data, 403);
    await call("billing/" + inv.id, "PATCH", { paymentStatus: "PAID" }, 403);
    await call("firm", "PATCH", { name: "Should not change" }, 403);
  } finally {
    courier.close();
    await new Promise<void>((resolve) => smtp.close(resolve));
    await db.auditLog.deleteMany({
      where: {
        firmId: {
          in: (
            await db.firm.findMany({
              where: { organizationId: org.id },
              select: { id: true },
            })
          ).map((f) => f.id),
        },
      },
    });
    await db.organization.delete({ where: { id: org.id } });
    await db.$disconnect();
  }
});
