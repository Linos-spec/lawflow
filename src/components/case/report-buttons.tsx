import { useState } from "react";
import { toast } from "sonner";
export function ReportButtons({
  caseId,
  title,
  text,
}: {
  caseId: string;
  title: string;
  text: string;
}) {
  const [busy, set] = useState(false);
  async function save(format: string) {
    set(true);
    try {
      const r = await fetch("/api/v1/cases/" + caseId + "/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format, title, text }),
      });
      if (!r.ok) throw Error();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await r.blob());
      a.download = title + "." + format;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch {
      toast.error("Could not generate this report. Try a shorter period.");
    } finally {
      set(false);
    }
  }
  return (
    <div className="flex flex-wrap gap-2">
      {["pdf", "docx"].map((f) => (
        <button
          className="lf-btn lf-btn-outline"
          disabled={busy}
          key={f}
          onClick={() => save(f)}
        >
          {title} · {f === "pdf" ? "PDF" : "Word"}
        </button>
      ))}
    </div>
  );
}

export function ReviewedReport({
  caseId,
  title,
  safe,
  internal,
  plain = false,
}: {
  caseId: string;
  title: string;
  safe: string;
  internal: string;
  plain?: boolean;
}) {
  const [privateCopy, setPrivate] = useState(false);
  const original = privateCopy
    ? "INTERNAL ONLY · Includes private working material\n" + internal
    : safe;
  const [edit, redact] = useState<{ source: string; text: string } | null>(
    null,
  );
  const text = edit?.source === original ? edit.text : original;
  return (
    <div className="space-y-2 my-3">
      <label className="block">
        {title} export audience
        <select
          className="lf-input"
          value={privateCopy ? "staff" : "sharing"}
          onChange={(e) => {
            setPrivate(e.target.value === "staff");
            redact(null);
          }}
        >
          <option value="sharing">Sharing copy · limited content</option>
          <option value="staff">
            Internal only · include private material
          </option>
        </select>
      </label>
      {privateCopy ? (
        <strong>
          Contains private information. Keep this copy within the firm.
        </strong>
      ) : (
        <p>
          Review names and terms before sharing. Private event and message
          details are excluded.
        </p>
      )}
      <label className="block">
        Preview and redact {title} body
        <textarea
          className="lf-input"
          rows={7}
          value={text}
          onChange={(e) => redact({ source: original, text: e.target.value })}
        />
      </label>
      <p>
        Edits apply to this download only. Changing the source resets this
        preview. Word and PDF include firm letterhead and the matter number.
      </p>
      {text !== original && (
        <button className="underline" onClick={() => redact(null)}>
          Reset preview
        </button>
      )}
      {text.trim() && (
        <>
          <ReportButtons caseId={caseId} title={title} text={text} />
          {plain && (
            <button
              className="lf-btn lf-btn-outline"
              onClick={() => {
                const a = document.createElement("a");
                a.href = URL.createObjectURL(
                  new Blob([text], { type: "text/plain" }),
                );
                a.download = title + ".txt";
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 5000);
              }}
            >
              {title}
            </button>
          )}
        </>
      )}
    </div>
  );
}
