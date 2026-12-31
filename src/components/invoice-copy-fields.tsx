import {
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
  return (
    <fieldset disabled={disabled} className="min-w-0 w-full space-y-3 text-sm">
      <legend className="sr-only">Invoice email</legend>
      <label className="block font-medium">
        {defaults ? "Default email subject" : "Email subject"}
        <input
          className="lf-input mt-1 w-full"
          placeholder={defaults ? defaultSubject : undefined}
          required={!defaults}
          maxLength={subjectLimit}
          value={copy.subject}
          onChange={(e) => onChange({ ...copy, subject: e.target.value })}
        />
      </label>
      {!defaults && !copy.subject.trim() && (
        <span className="block text-red-700">Enter an email subject.</span>
      )}
      <label className="block font-medium">
        {defaults ? "Default message (optional)" : "Message (optional)"}
        <textarea
          className="lf-input mt-1 w-full"
          rows={3}
          maxLength={messageLimit}
          value={copy.message}
          placeholder="Add a personal note above the invoice details…"
          onChange={(e) => onChange({ ...copy, message: e.target.value })}
        />
      </label>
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
