"use client";

import { invoiceCopy } from "@/lib/invoice-copy";
import {
  InvoiceCopyFields,
  type CopyFields,
} from "@/components/invoice-copy-fields";
import { useEffect, useRef, useState } from "react";
import { Download, Eye, FileText, Loader2, Mail, Send, X } from "lucide-react";

type Preview = {
  draft?: Record<string, string>;
  version?: string;
  subject: string;
  html: string;
  filename: string;
  pdf: string;
  pages: string[];
};
type Props = (
  | {
      branding: Record<string, string>;
      invoice?: never;
      copy?: never;
      onChange?: never;
    }
  | (CopyFields & {
      branding?: never;
      invoice: {
        id: string;
        updatedAt: string;
        client: { email: string | null } | null;
      };
    })
) & {
  email: string;
  disabled: boolean;
};

export function InvoicePreview({
  branding,
  invoice,
  email,
  disabled,
  copy,
  onChange,
}: Props) {
  const sameAddress =
    !!invoice &&
    !!email &&
    email.trim().toLowerCase() === invoice.client?.email?.trim().toLowerCase();
  const dialog = useRef<HTMLDialogElement>(null);
  const [sample, setSample] = useState<Preview | null>(null);
  const [pdf, setPdf] = useState(false);
  const [busy, setBusy] = useState<"send" | "preview" | null>(null);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(false);
  useEffect(() => {
    if (!cooldown) return;
    const timeout = setTimeout(() => setCooldown(false), 60000);
    return () => clearTimeout(timeout);
  }, [cooldown]);

  useEffect(() => {
    if (sample) dialog.current?.showModal();
  }, [sample]);

  async function run(action: "preview" | "send") {
    if (busy || disabled) return;
    setBusy(action);
    setError("");
    setSent(false);
    // A test sent from the dialog should match the exact draft previewed.
    const draft =
      sample?.draft ??
      (branding ? { ...branding, email: branding.email.trim() } : undefined);
    try {
      const res = await fetch(
        invoice
          ? `/api/v1/billing/${invoice.id}/test-invoice`
          : "/api/v1/firm/test-invoice",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            copy,
            branding: draft,
            updatedAt: invoice?.updatedAt,
            version: action === "send" ? sample?.version : undefined,
            confirmAccount: action === "send" ? email : undefined,
          }),
        },
      );
      const result = await res.json().catch(() => null);
      if (!res.ok || !result?.success)
        throw new Error(
          result?.error || "Could not process the invoice. Please try again.",
        );
      if (action === "send") {
        setSent(true);
        setCooldown(true);
      } else {
        setPdf(false);
        setSample({ ...result.data, draft });
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not prepare the invoice.",
      );
    } finally {
      setBusy(null);
    }
  }
  const sendButton = (
    <button
      type="button"
      className="lf-btn lf-btn-primary"
      disabled={
        (copy && !invoiceCopy.safeParse(copy).success) ||
        disabled ||
        !!busy ||
        !email ||
        sameAddress ||
        cooldown
      }
      onClick={() => run("send")}
    >
      {busy === "send" ? (
        <Loader2 size={16} className="animate-spin" />
      ) : (
        <Send size={16} />
      )}
      {busy === "send"
        ? "Sending…"
        : cooldown
          ? "Test requested"
          : "Send Test Invoice"}
    </button>
  );
  const status = error ? (
    <p role="alert" className="text-sm text-red-700">
      {error}
    </p>
  ) : sent ? (
    <p role="status" className="text-sm text-green-800">
      Mail server accepted the test for {email}. Check your inbox.
    </p>
  ) : null;
  return (
    <section
      className={
        invoice
          ? "sample-invoice-tools invoice-review no-print"
          : "sample-invoice-tools"
      }
      aria-label={invoice ? "Review invoice" : "Test invoice"}
    >
      <div>
        <h3 className="font-semibold">
          {invoice ? "Review before sending" : "Preview your invoice"}
        </h3>
        <p>
          {invoice ? (
            sameAddress ? (
              "Your email matches the client’s address. Preview only."
            ) : (
              <>
                Test copies include client details and go only to{" "}
                <strong>{email}</strong>.
              </>
            )
          ) : (
            <>
              Uses the details above, including unsaved changes. A test goes
              only to <strong>{email}</strong>. No client is billed.
            </>
          )}
        </p>
      </div>
      {invoice && (
        <InvoiceCopyFields
          copy={copy}
          disabled={disabled || !!busy}
          onChange={(next) => {
            setSent(false);
            setError("");
            onChange(next);
          }}
        />
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="lf-btn lf-btn-outline"
          disabled={
            disabled || !!busy || (copy && !invoiceCopy.safeParse(copy).success)
          }
          onClick={() => run("preview")}
        >
          {busy === "preview" ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <Eye size={16} />
          )}
          {busy === "preview" ? "Preparing…" : "Preview Invoice"}
        </button>
        {sendButton}
      </div>
      {!sample && status}
      <dialog
        className="sample-invoice-dialog"
        ref={dialog}
        aria-labelledby="sample-invoice-title"
        onClose={() => setSample(null)}
      >
        {sample && (
          <>
            <header>
              <div className="flex items-center justify-between gap-2">
                <h2 id="sample-invoice-title">Invoice preview</h2>
                <button
                  type="button"
                  aria-label="Close preview"
                  onClick={() => dialog.current?.close()}
                >
                  <X size={20} />
                </button>
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <button
                  type="button"
                  aria-pressed={!pdf}
                  onClick={() => setPdf(false)}
                >
                  <Mail size={16} />
                  Email
                </button>
                <button
                  type="button"
                  aria-pressed={pdf}
                  onClick={() => setPdf(true)}
                >
                  <FileText size={16} />
                  PDF
                </button>
                <a
                  download={sample.filename}
                  href={"data:application/pdf;base64," + sample.pdf}
                >
                  <Download size={16} />
                  Download PDF
                </a>
              </div>
            </header>
            {pdf ? (
              <div className="sample-pages" tabIndex={0}>
                {sample.pages.length ? (
                  sample.pages.map((src, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={i}
                      src={src}
                      alt={
                        (invoice ? "Invoice page " : "Sample invoice page ") +
                        (i + 1)
                      }
                    />
                  ))
                ) : (
                  <p>Use Download PDF to view the attachment.</p>
                )}
              </div>
            ) : (
              <div className="sample-email">
                {invoice && (
                  <p className="text-sm">
                    Client email •{" "}
                    {invoice.client?.email?.trim() || "No email on file"}
                  </p>
                )}
                <strong>{sample.subject}</strong>
                <iframe
                  title={invoice ? "Invoice email" : "Test invoice email"}
                  sandbox=""
                  srcDoc={
                    '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; img-src data:; style-src &#39;unsafe-inline&#39;"><style>body{overflow-wrap:anywhere} @media(max-width:400px){td,th{padding:4px 2px;font-size:12px}}</style>' +
                    sample.html
                  }
                />
              </div>
            )}
            <footer>
              <div>
                {status || (
                  <p>
                    {sameAddress
                      ? "Test unavailable • client address"
                      : "Test recipient"}
                    <br />
                    <strong>{email}</strong>
                  </p>
                )}
              </div>
              {sendButton}
            </footer>
          </>
        )}
      </dialog>
    </section>
  );
}
