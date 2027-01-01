"use client";
import { useState } from "react";
import Link from "next/link";
import { CheckCircle, ShieldCheck, CalendarDays, Files } from "lucide-react";
import { progress } from "@/lib/family-plan";
const steps = [
  {
    title: "Review the parties",
    icon: ShieldCheck,
    text: "Alex Rivera is asking about child custody. The other parent, Sam Lee, has a similar name to someone in another file. Keep the intake on hold while the match is reviewed.",
    button: "Hold for review",
  },
  {
    title: "Confirm the hearing",
    icon: CalendarDays,
    text: "The reviewer documented that the records concern different people. The intake mentions June 8. The court notice shows June 10, 2030. Confirm only the verified date.",
    button: "Confirm June 10",
  },
  {
    title: "Track financial disclosures",
    icon: Files,
    text: "Alex uploaded an income statement through the portal. Update the checklist to show that it arrived and still needs review.",
    button: "Update checklist",
  },
  {
    title: "Your case overview",
    icon: CheckCircle,
    text: "Alex chose portal-only contact. Use Communications to request outstanding documents. Email is blocked for this client.",
    button: "Restart demo",
  },
];
export default function Demo() {
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState("Requested");
  const { title, text, icon: Icon, button } = steps[step];
  return (
    <main
      className="min-h-screen p-5 sm:p-12"
      style={{ background: "#f1f5fa", color: "#102640" }}
    >
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <strong>Linoscore Legal</strong>
          <Link className="lf-btn lf-btn-outline" href="/register?for=family">
            Request firm access
          </Link>
        </div>
        <p className="text-sm">
          Family law demo · Fictional records · No data saved
        </p>
        <div className="flex gap-2">
          {steps.map((s, i) => (
            <div
              key={s.title}
              className="h-1 flex-1 rounded"
              style={{ background: i <= step ? "#147165" : "#ccd8e5" }}
            />
          ))}
        </div>
        <section className="lf-card p-5 sm:p-8 space-y-5" aria-live="polite">
          <div className="flex items-center gap-2">
            <Icon size={22} />
            Step {step + 1} of 4
          </div>
          <h1 className="font-semibold text-2xl">{title}</h1>
          <p>{text}</p>
          <div className="rounded-lg bg-slate-50 p-4 space-y-2 text-sm">
            <strong>Rivera · Child custody</strong>
            <p>Contact · Portal only</p>
            <p>
              Conflict ·{" "}
              {step === 0 ? "Potential match" : "Reviewed and cleared"}
            </p>
            <p>
              Hearing · {step < 2 ? "Awaiting verification" : "Jun 10, 2030"}
            </p>
            {step === 2 ? (
              <label className="block">
                Income statement
                <select
                  className="lf-input"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  {progress.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            ) : (
              <p>Income statement · {status}</p>
            )}
            {step === 3 && (
              <p>
                Next steps · Review income statement and request parenting plan
              </p>
            )}
          </div>
          <button
            className="lf-btn lf-btn-primary"
            disabled={step === 2 && status !== "Received"}
            onClick={() => {
              if (step === 3) setStatus("Requested");
              setStep((step + 1) % 4);
            }}
          >
            {button}
          </button>
        </section>
        <p className="text-sm">
          Real firm workspaces require approval. This tour does not open a case
          or send messages.
        </p>
      </div>
    </main>
  );
}
