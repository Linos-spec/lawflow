import { getOrgFirmIds, unauthorizedResponse } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { errorResponse } from "@/lib/api/response";
import { z } from "zod";
import PdfPrinter from "pdfmake";
import fonts from "pdfmake/build/vfs_fonts";
import { Document, Packer, Paragraph, ImageRun, HeadingLevel } from "docx";
import { entitledOr402 } from "@/lib/entitlement";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ caseId: string }> },
) {
  const ctx = await getOrgFirmIds();
  if (!ctx?.firmId) return unauthorizedResponse();
  const block = await entitledOr402(ctx.firmId);
  if (block) return block;
  const { caseId } = await params;
  const matter = await prisma.case.findFirst({
    where: { firmId: ctx.firmId, id: caseId },
    select: {
      caseNumber: true,
      firm: {
        select: { invoiceLogo: true, name: true, address: true, phone: true },
      },
    },
  });
  if (!matter) return errorResponse("Matter not found", 404);
  const parsed = z
    .object({
      format: z.enum(["pdf", "docx"]),
      title: z.string().min(1).max(100),
      text: z.string().min(1).max(300000),
    })
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return errorResponse("Check the report length and title.");
  const { format, title, text } = parsed.data;
  const f = matter.firm;
  const logo = f.invoiceLogo?.startsWith("data:image/png;base64,")
    ? f.invoiceLogo
    : null;
  const lines = [
    [f.address, f.phone].filter(Boolean).join(" · "),
    "Confidential · " + matter.caseNumber,
    ...text.split("\n"),
  ].filter(Boolean);
  let data: Buffer;
  if (format === "pdf") {
    const printer = new PdfPrinter({
      Roboto: {
        normal: Buffer.from(fonts["Roboto-Regular.ttf"], "base64"),
        bold: Buffer.from(fonts["Roboto-Medium.ttf"], "base64"),
      },
    });
    const pdf = printer.createPdfKitDocument({
      pageSize: "LETTER",
      pageMargins: [48, 54, 48, 60],
      defaultStyle: { font: "Roboto", fontSize: 10, lineHeight: 1.25 },
      content: [
        ...(logo ? [{ image: logo, fit: [95, 52] as [number, number] }] : []),
        { text: f.name, fontSize: 14, color: "#0c5368", bold: true },
        { text: title, fontSize: 21, bold: true, margin: [0, 12, 0, 14] },
        ...lines.map((line) => ({
          text: line,
          margin: [0, 0, 0, 7] as [number, number, number, number],
        })),
      ],
      footer: (n, total) => ({
        text: "Confidential   ·   " + n + " / " + total,
        alignment: "center",
        fontSize: 9,
      }),
    });
    data = await new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      pdf.on("data", (b: Buffer) => chunks.push(b));
      pdf.on("end", () => resolve(Buffer.concat(chunks)));
      pdf.on("error", reject);
      pdf.end();
    });
  } else {
    const image = logo ? Buffer.from(logo.split(",")[1], "base64") : null;
    const w = image?.readUInt32BE(16) || 1,
      h = image?.readUInt32BE(20) || 1,
      scale = Math.min(160 / w, 75 / h);
    data = await Packer.toBuffer(
      new Document({
        sections: [
          {
            children: [
              ...(image
                ? [
                    new Paragraph({
                      children: [
                        new ImageRun({
                          type: "png",
                          data: image,
                          transformation: {
                            width: Math.round(w * scale),
                            height: Math.round(h * scale),
                          },
                        }),
                      ],
                    }),
                  ]
                : []),
              new Paragraph({ text: f.name, heading: HeadingLevel.HEADING_2 }),
              new Paragraph({ text: title, heading: HeadingLevel.TITLE }),
              ...lines.map(
                (line) =>
                  new Paragraph({ text: line, spacing: { after: 140 } }),
              ),
            ],
          },
        ],
      }),
    );
  }
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type":
        format === "pdf"
          ? "application/pdf"
          : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition":
        'attachment; filename="family-report.' + format + '"',
      "Cache-Control": "private, no-store",
    },
  });
}
