import PdfPrinter from "pdfmake";
import fonts from "pdfmake/build/vfs_fonts";
import type { TDocumentDefinitions, TableCell } from "pdfmake/interfaces";
import type { invoiceMessage } from "./invoice-email";

const printer = new PdfPrinter({
  Roboto: {
    normal: Buffer.from(fonts["Roboto-Regular.ttf"], "base64"),
    bold: Buffer.from(fonts["Roboto-Medium.ttf"], "base64"),
  },
});

const navy = "#102640";
const muted = "#495f74";
const pale = "#edf3fa";

// Only the client-facing fields shared with the email can enter the PDF.
export async function invoicePdf({
  intro: [firm, subject, client, issued, due],
  headings,
  lines,
  summary,
  logo,
  contact,
  payment,
}: ReturnType<typeof invoiceMessage>["pdf"]) {
  const cells = (row: string[], header = false): TableCell[] =>
    row.map((text, i) => ({
      text,
      alignment: i ? "right" : "left",
      bold: header || i === 3,
      color: header ? "white" : navy,
      fillColor: header ? navy : undefined,
      fontSize: header ? 9 : 10,
      margin: [4, 4, 4, 4],
    }));
  const definition: TDocumentDefinitions = {
    pageSize: "LETTER",
    pageMargins: [46, 68, 46, 58],
    info: { title: subject, author: firm },
    defaultStyle: { font: "Roboto", fontSize: 11, color: navy },
    header: {
      margin: [46, 30, 46, 0],
      stack: [
        { text: subject, color: muted, fontSize: 10, alignment: "right" },
        {
          canvas: [
            {
              type: "line",
              x1: 0,
              y1: 8,
              x2: 520,
              y2: 8,
              lineWidth: 2,
              lineColor: "#c79842",
            },
          ],
        },
      ],
    },
    footer: (page, count) => ({
      margin: [46, 12, 46, 0],
      color: muted,
      fontSize: 9,
      columns: [
        { text: subject },
        { text: "Page " + page + " of " + count, alignment: "right" },
      ],
    }),
    content: [
      {
        columns: [
          ...(logo
            ? [{ image: logo, fit: [115, 62] as [number, number], width: 115 }]
            : []),
          {
            width: "*",
            stack: [
              { text: firm, bold: true, fontSize: 20 },
              {
                text: contact.join("\n"),
                fontSize: 10,
                color: muted,
                lineHeight: 1.18,
                margin: [0, 4, 0, 0],
              },
            ],
          },
        ],
        columnGap: 18,
      },
      {
        text: "INVOICE",
        characterSpacing: 2,
        fontSize: 11,
        bold: true,
        color: muted,
        margin: [0, 18, 0, 7],
      },
      {
        columns: [
          { text: client, width: "*", bold: true, fontSize: 13 },
          {
            width: 160,
            stack: [
              { text: issued, color: muted },
              { text: due, bold: true, margin: [0, 4, 0, 0] },
            ],
            alignment: "right",
          },
        ],
        columnGap: 16,
        margin: [0, 0, 0, 22],
      },
      {
        table: {
          headerRows: 1,
          // Allow unusually long descriptions to flow across pages. Forcing
          // an oversized row to stay together can cause pdfmake to drop it.
          dontBreakRows: lines.every(
            ([description]) =>
              description.length <= 400 && description.split(/[\r\n]/).length <= 8,
          ),
          widths: ["*", 62, 94, 100],
          body: [cells(headings, true), ...lines.map((row) => cells(row))],
        },
        layout: {
          vLineWidth: () => 0,
          hLineWidth: () => 0.6,
          hLineColor: () => "#dce4ee",
          fillColor: (i) => (i % 2 ? "#ffffff" : "#f7f9fc"),
        },
      },
      {
        margin: [240, 16, 0, 0],
        table: {
          widths: ["*"],
          dontBreakRows: true,
          body: [
            [
              {
                stack: summary.map(([label, value], i) => ({
                  columns: [
                    { text: label },
                    { text: value, alignment: "right" as const },
                  ],
                  bold: i === 2,
                  fontSize: i === 2 ? 14 : 11,
                  margin: [9, 6, 9, 6] as [number, number, number, number],
                })),
                fillColor: pale,
              },
            ],
          ],
        },
        layout: "noBorders",
      },
      ...(payment
        ? [
            {
              margin: [0, 20, 0, 0] as [number, number, number, number],
              table: {
                headerRows: 1,
                keepWithHeaderRows: 1,
                widths: ["*"],
                body: [
                  [
                    {
                      text: "Payment instructions",
                      bold: true,
                      fontSize: 12,
                      color: navy,
                      fillColor: pale,
                      margin: [10, 8, 10, 2],
                    },
                  ],
                  [
                    {
                      text: payment,
                      fontSize: 10,
                      lineHeight: 1.25,
                      color: navy,
                      fillColor: pale,
                      margin: [10, 0, 10, 8],
                    },
                  ],
                ],
              },
              layout: "noBorders",
            } as import("pdfmake/interfaces").Content,
          ]
        : []),
    ],
  };
  const doc = printer.createPdfKitDocument(definition);
  const content = await new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.once("error", reject);
    doc.once("end", () => resolve(Buffer.concat(chunks)));
    doc.end();
  });
  const filename =
    subject.replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 100) + ".pdf";
  return { filename, content, contentType: "application/pdf" };
}
