import {contactSelect} from "./contact-safety";
import type { Prisma } from "@prisma/client";

// Keep the preview and both mail destinations on the same firm-scoped data.
export function loadInvoiceForDelivery(
  tx: Prisma.TransactionClient,
  firmId: string,
  id: string,
) {
  return tx.billingRecord.findFirst({
    where: { id, firmId, client: { firmId }, case: { firmId } },
    include: {
      lineItems: {
        orderBy: { id: "asc" },
        select: { description: true, quantity: true, rate: true, amount: true },
      },
      firm: {
        select: {
          updatedAt: true,
          name: true,
          email: true,
          address: true,
          phone: true,
          website: true,
          invoiceLogo: true,
          paymentInstructions: true,
          invoiceEmailSubject: true,
          invoiceEmailMessage: true,
        },
      },
      client: { select: { ...contactSelect,id:true,updatedAt: true, email: true, name: true } },
      case: { select: { clientId: true } },
    },
  });
}
