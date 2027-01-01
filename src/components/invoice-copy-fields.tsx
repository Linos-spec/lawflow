import { useRef, useState } from "react";
import {
  invoicePlaceholders,
  defaultSubject,
  subjectLimit,
  messageLimit,
  type InvoiceCopy,
} from "@/lib/invoice-copy";

export type CopyFields = {
  copy: InvoiceCopy;
  onChange: (next: InvoiceCopy) => void;
};

export function InvoiceCopyFields({
  copy,
  onChange,
  disabled,
  defaults = false,
}: CopyFields & { disabled: boolean; defaults?: boolean }) {
  const subjectRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const [target, setTarget] = useState<keyof InvoiceCopy>("message");
  const [warning, setWarning] = useState("");
  function insert(token: string) {
    const field =
      target === "subject" ? subjectRef.current : messageRef.current;
    if (!field) return;
    const start = field.selectionStart ?? field.value.length;
    const end = field.selectionEnd ?? start;
    const next = field.value.slice(0, start) + token + field.value.slice(end);
    if (next.length > field.maxLength) {
      setWarning("Shorten the " + target + " before inserting this field.");
      return;
    }
    setWarning("");
    onChange({ ...copy, [target]: next });
    field.focus();
    requestAnimationFrame(() =>
      field.setSelectionRange(start + token.length, start + token.length),
    );
  }
  return (
    <fieldset disabled={disabled} className="min-w-0 w-full space-y-3 text-sm">
      <legend className="sr-only">Invoice email</legend>
      {defaults && (
        <div className="space-y-2">
          <div className="text-xs font-medium">Insert into {target}</div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(invoicePlaceholders).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className="lf-btn lf-btn-outline"
                title={"{" + key + "}"}
                onClick={() => insert("{" + key + "}")}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="text-xs">
            Invoice amount uses the full total. Missing due dates display “Not
            set”.
          </p>
          {warning && <span role="alert">{warning}</span>}
        </div>
      )}
      <label className="block font-medium">
        {defaults ? "Default email subject" : "Email subject"}
        <input
          ref={subjectRef}
          onFocus={() => {
            setTarget("subject");
            setWarning("");
          }}
          className="lf-input mt-1 w-full"
          placeholder={defaults ? defaultSubject : undefined}
          required={!defaults}
          maxLength={subjectLimit}
          value={copy.subject}
          onChange={(e) => onChange({ ...copy, subject: e.target.value })}
        />
      </label>
      <button className="lf-btn lf-btn-outline" type="button" onClick={()=>onChange({...copy,subject:"A message from our office"})}>Use neutral subject</button>
      {!defaults && !copy.subject.trim() && (
        <span className="block text-red-700">Enter an email subject.</span>
      )}
      <label className="block font-medium">
        {defaults ? "Default message (optional)" : "Message (optional)"}
        <textarea
          ref={messageRef}
          onFocus={() => {
            setTarget("message");
            setWarning("");
          }}
          className="lf-input mt-1 w-full"
          rows={defaults ? 6 : 3}
          maxLength={messageLimit}
          value={copy.message}
          placeholder="Add a personal note above the invoice details…"
          onChange={(e) => onChange({ ...copy, message: e.target.value })}
        />
      </label>
      {(copy.subject.length > subjectLimit ||
        copy.message.length > messageLimit) && (
        <span role="alert" className="block text-red-700">
          Shorten the personalized subject to {subjectLimit} characters and
          message to {messageLimit} before sending.
        </span>
      )}
      <div className="flex justify-between gap-3 text-xs">
        <span>
          {defaults
            ? "Leave both fields blank to use the standard subject and no message."
            : "For this email only. Edits clear when you leave or reload."}
        </span>
        <span>
          {copy.message.length}/{messageLimit}
        </span>
      </div>
    </fieldset>
  );
}
