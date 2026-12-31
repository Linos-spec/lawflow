"use client";

import { invoiceCopy } from "@/lib/invoice-copy";
import {
  InvoiceCopyFields,
  type CopyFields,
} from "@/components/invoice-copy-fields";
import { useRef, useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { Mail } from "lucide-react";
import { toast } from "sonner";
import { can } from "@/lib/rbac";
import { formatCurrency } from "@/lib/utils";

type Props = CopyFields & {
  invoice: {
    id: string;
    invoiceNumber: string;
    updatedAt: string;
    paymentStatus: string;
    client: { id: string; name: string; email: string | null } | null;
  };
  balance: number;
  disabled: boolean;
};

export function InvoiceEmail({
  invoice,
  balance,
  disabled,
  copy,
  onChange,
}: Props) {
  const { data } = useSession();
  const dialog = useRef<HTMLDialogElement>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [accepted, setAccepted] = useState(false);
  const recipient = invoice.client?.email?.trim();
  if (
    !can(data?.user.role, "billing.manage") ||
    invoice.paymentStatus === "VOID"
  )
    return null;
  async function send() {
    if (sending || !recipient) return;
    setSending(true);
    setError("");
    try {
      const response = await fetch(`/api/v1/billing/${invoice.id}/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ copy, recipient, updatedAt: invoice.updatedAt }),
      });
      const result = await response.json();
      if (!response.ok || !result.data?.accepted) {
        setError(result.error || "Check the audit log before retrying.");
        return;
      }
      setAccepted(true);
      dialog.current?.close();
      toast.success("Invoice accepted by the outgoing mail server.");
    } catch {
      setError(
        "The connection was interrupted. Check the audit log before retrying.",
      );
    } finally {
      setSending(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="lf-btn lf-btn-primary"
        disabled={disabled || sending}
        onClick={() => {
          setError("");
          dialog.current?.showModal();
        }}
      >
        <Mail size={16} />
        {accepted ? "Email again" : "Email invoice"}
      </button>
      <dialog
        ref={dialog}
        className="invoice-email"
        aria-labelledby="send-title"
        onCancel={(e) => {
          if (sending) e.preventDefault();
        }}
      >
        <h2 id="send-title">Email invoice {invoice.invoiceNumber}</h2>
        {recipient ? (
          <>
            <p>
              Send to {invoice.client?.name} at <strong>{recipient}</strong>?
            </p>
            <InvoiceCopyFields
              copy={copy}
              onChange={onChange}
              disabled={sending}
            />
            <p>
              The email includes an itemized PDF attachment with a balance of{" "}
              <strong>{formatCurrency(balance)}</strong>. Internal notes and
              case details are excluded. Review line descriptions for
              confidential information before sending.
            </p>
          </>
        ) : (
          <p>
            Add an email address to the client record before sending this
            invoice.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className="lf-btn lf-btn-outline"
            disabled={sending}
            onClick={() => dialog.current?.close()}
          >
            Cancel
          </button>
          {recipient ? (
            <button
              type="button"
              className="lf-btn lf-btn-primary"
              disabled={sending || !invoiceCopy.safeParse(copy).success}
              onClick={send}
            >
              {sending ? "Sending…" : "Send invoice"}
            </button>
          ) : (
            invoice.client && (
              <Link
                className="lf-btn lf-btn-primary"
                href={`/clients/${invoice.client.id}/edit`}
              >
                Edit client
              </Link>
            )
          )}
        </div>
      </dialog>
    </>
  );
}
