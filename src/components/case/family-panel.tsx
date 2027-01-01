import { useState } from "react";
import { toast } from "sonner";
import { initialPlan, roles, progress, type Plan } from "@/lib/family-plan";
export interface FamilyFields {
  updatedAt: string;
  matterSubtype: string | null;
  familyPlan: Plan | null;
  hearingReview: string | null;
  hearingOwnerId: string | null;
  hearingDeadlineId: string | null;
}
export function FamilyPanel({
  matter: m,
  owner,
  reload,
}: {
  matter: FamilyFields & { id: string; opposingParties: string[] };
  owner?: string;
  reload: () => Promise<void>;
}) {
  const [plan, setPlan] = useState(
    m.familyPlan ?? initialPlan(m.matterSubtype),
  );
  const [date, setDate] = useState("");
  const [title, setTitle] = useState("Family court hearing");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  function change(next: Plan) {
    setPlan(next);
    setDirty(true);
  }
  async function send(data: object) {
    setBusy(true);
    try {
      const res = await fetch("/api/v1/cases/" + m.id + "/family", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, updatedAt: m.updatedAt }),
      });
      if (!res.ok) {
        toast.error((await res.json()).error);
        return;
      }
      toast.success("Matter updated");
      await reload();
    } catch {
      toast.error("Check the matter before trying again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      aria-label="Family matter"
      className="lf-card p-4 space-y-3 mb-4 text-sm"
    >
      <h2 className="font-semibold">
        Family law · {m.matterSubtype || "Matter checklist"}
      </h2>
      {m.hearingReview && (
        <fieldset disabled={busy || dirty} className="space-y-2 min-w-0">
          <legend className="font-semibold">
            Date awaiting review · {owner || "Intake reviewer"}
          </legend>
          <p className="break-words">{m.hearingReview}</p>
          <p>
            Check the notice before adding a date. Enter additional events under
            Deadlines.
          </p>
          <div className="flex flex-wrap gap-2 items-end">
            <label>
              Event title
              <input
                className="lf-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label>
              Verified date
              <input
                className="lf-input"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <button
              className="lf-btn lf-btn-primary"
              disabled={!date || !title.trim()}
              onClick={() => send({ action: "confirm", date, title })}
            >
              Confirm hearing
            </button>
          </div>
          <details>
            <summary>Dismiss without scheduling</summary>
            <label>
              Reason
              <input
                className="lf-input"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <button
              className="lf-btn lf-btn-outline"
              disabled={reason.trim().length < 3}
              onClick={() => send({ action: "dismiss", reason })}
            >
              Dismiss date
            </button>
          </details>
        </fieldset>
      )}
      <details open={dirty || undefined}>
        <summary className="cursor-pointer font-medium">
          People and documents · {plan.parties.length} related people ·{" "}
          {
            plan.documents.filter(
              (d) => !["Reviewed", "Not applicable"].includes(d.status),
            ).length
          }{" "}
          open items
        </summary>
        <fieldset disabled={busy} className="space-y-3 mt-3 min-w-0">
          {m.opposingParties.length > 0 && (
            <p>Opposing parties from case · {m.opposingParties.join(", ")}</p>
          )}
          {plan.parties.map((p, i) => (
            <div className="flex flex-wrap gap-2" key={i}>
              <select
                className="lf-input"
                aria-label={"Party role " + (i + 1)}
                value={p.role}
                onChange={(e) =>
                  change({
                    ...plan,
                    parties: plan.parties.map((v, j) =>
                      i === j
                        ? { ...v, role: e.target.value as typeof v.role }
                        : v,
                    ),
                  })
                }
              >
                {roles.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
              <input
                className="lf-input"
                aria-label={"Party name " + (i + 1)}
                value={p.name}
                maxLength={200}
                onChange={(e) =>
                  change({
                    ...plan,
                    parties: plan.parties.map((v, j) =>
                      i === j ? { ...v, name: e.target.value } : v,
                    ),
                  })
                }
              />
              <button
                className="lf-btn lf-btn-outline"
                onClick={() =>
                  change({
                    ...plan,
                    parties: plan.parties.filter((_, j) => i !== j),
                  })
                }
              >
                Remove person
              </button>
            </div>
          ))}
          <button
            className="lf-btn lf-btn-outline"
            onClick={() =>
              change({
                ...plan,
                parties: [...plan.parties, { name: "", role: "Other" }],
              })
            }
          >
            Add related person
          </button>
          <h3 className="font-semibold">Document checklist</h3>
          {plan.documents.map((doc, i) => (
            <div className="grid sm:grid-cols-2 gap-2" key={i}>
              <input
                className="lf-input"
                aria-label={"Document name " + (i + 1)}
                value={doc.name}
                onChange={(e) =>
                  change({
                    ...plan,
                    documents: plan.documents.map((v, j) =>
                      i === j ? { ...v, name: e.target.value } : v,
                    ),
                  })
                }
              />
              <select
                className="lf-input"
                aria-label={"Document status " + (i + 1)}
                value={doc.status}
                onChange={(e) =>
                  change({
                    ...plan,
                    documents: plan.documents.map((v, j) =>
                      i === j
                        ? { ...v, status: e.target.value as typeof v.status }
                        : v,
                    ),
                  })
                }
              >
                {progress.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <span>
                {
                  {
                    Outstanding: "Request via a safe channel",
                    Requested: "Follow up",
                    Received: "Review the file",
                    Reviewed: "Complete",
                    "Not applicable": "No action",
                  }[doc.status]
                }
              </span>
              <button
                className="lf-btn lf-btn-outline"
                onClick={() =>
                  change({
                    ...plan,
                    documents: plan.documents.filter((_, j) => j !== i),
                  })
                }
              >
                Remove item
              </button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <button
              className="lf-btn lf-btn-outline"
              onClick={() =>
                change({
                  ...plan,
                  documents: [
                    ...plan.documents,
                    { name: "", status: "Outstanding" },
                  ],
                })
              }
            >
              Add document item
            </button>
            <button
              className="lf-btn lf-btn-primary"
              disabled={!dirty}
              onClick={() => send({ action: "save", plan })}
            >
              Save checklist
            </button>
          </div>
        </fieldset>
      </details>
    </section>
  );
}
