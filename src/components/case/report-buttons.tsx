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
