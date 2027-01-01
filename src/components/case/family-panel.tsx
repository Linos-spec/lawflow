import { useState } from "react";
import { toast } from "sonner";
import { PartyDecision, type PartyReview } from "../party-review";
import { FamilyRegister } from "./family-register";
import {
  reported,
  initialPlan,
  withOpponents,
  roles,
  progress,
  type Plan,
} from "@/lib/family-plan";
export interface FamilyFields {
  portalActive: boolean;
  updatedAt: string;
  matterSubtype: string | null;
  familyPlan: Plan | null;
  hearingReview: string | null;
  hearingOwners: string[];
  hearingOwnerId: string | null;
  hearingDeadlineId: string | null;
}
export function FamilyPanel({
  matter: m,
  docs,
  users,
  owner,
  reload,
}: {
  docs: { id: string; title: string; currentVersionId?: string | null }[];
  users: { id: string; name: string }[];
  matter: FamilyFields & {
    deadlines: { id: string; dueDate: string; title: string; status: string }[];
    id: string;
    opposingParties: string[];
  };
  owner?: string;
  reload: () => Promise<void>;
}) {
  const [plan, setPlan] = useState(
    withOpponents(
      m.familyPlan ?? initialPlan(m.matterSubtype),
      m.opposingParties,
    ),
  );
  const [review, setReview] = useState<PartyReview | null>(null);
  const [date, setDate] = useState("");
  const [title, setTitle] = useState("Family court hearing");
  const events = reported(m.hearingReview);
  const [index, choose] = useState(0);
  const [split, editSplit] = useState(events[0] || "");
  const [info, setInfo] = useState({
    time: "",
    zone: "",
    location: "",
    source: "",
    judge: "",
    remind: "",
    type: "COURT_APPEARANCE",
  });
  const [link, selectLink] = useState("");
  const same = m.deadlines.filter(
    (d) => d.status !== "CANCELLED" && d.dueDate.slice(0, 10) === date,
  );
  function updateDoc(i: number, patch: Partial<Plan["documents"][number]>) {
    change({
      ...plan,
      documents: plan.documents.map((v, j) =>
        i === j ? { ...v, ...patch } : v,
      ),
    });
  }
  const [reconciled, checkDates] = useState(false);
  const [allDay, wholeDay] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  function change(next: Plan) {
    setReview(null);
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
        const reply = await res.json();
        setReview(reply.review ?? null);
        toast.error(reply.error);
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
            Date awaiting review ·{" "}
            {users.find((u) => u.id === m.hearingOwners[index])?.name ||
              owner ||
              "Intake reviewer"}
          </legend>
          <ol className="list-decimal pl-5 break-words">
            {events.map((v, i) => (
              <li key={i}>
                {v}
                {i === index ? (
                  " · Reviewing now"
                ) : (
                  <button
                    className="underline ml-2"
                    onClick={() => {
                      choose(i);
                      checkDates(false);
                      wholeDay(false);
                      editSplit(v);
                      setDate("");
                      selectLink("");
                      setReason("");
                      setTitle("Family court hearing");
                      setInfo({
                        time: "",
                        zone: "",
                        location: "",
                        source: "",
                        judge: "",
                        remind: "",
                        type: "COURT_APPEARANCE",
                      });
                    }}
                  >
                    Review this event
                  </button>
                )}
                <label className="block">
                  Assigned to
                  <select
                    className="lf-input"
                    aria-label={"Event reviewer " + (i + 1)}
                    value={m.hearingOwners[i] || m.hearingOwnerId || ""}
                    onChange={(e) =>
                      send({
                        action: "assign",
                        index: i,
                        owner: e.target.value,
                      })
                    }
                  >
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </label>
              </li>
            ))}
          </ol>
          <p>
            Verify the selected entry against the notice. If it contains
            multiple events, separate them before confirming.
          </p>
          <label className="block">
            <input
              type="checkbox"
              checked={reconciled}
              onChange={(e) => checkDates(e.target.checked)}
            />{" "}
            I checked the notice and accounted for every reported date
            separately.
          </label>
          {!info.time && (
            <label className="block">
              <input
                type="checkbox"
                checked={allDay}
                onChange={(e) => wholeDay(e.target.checked)}
              />{" "}
              Verified all-day date without a scheduled time
            </label>
          )}
          <details>
            <summary>Split selected entry into multiple events</summary>
            <textarea
              className="lf-input"
              aria-label="One event per line"
              value={split}
              onChange={(e) => editSplit(e.target.value)}
            />
            <button
              className="lf-btn lf-btn-outline"
              onClick={() => send({ action: "split", index, text: split })}
            >
              Save separate events
            </button>
          </details>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <label>
              Event type
              <select
                className="lf-input"
                value={info.type}
                onChange={(e) => setInfo({ ...info, type: e.target.value })}
              >
                {[
                  "COURT_APPEARANCE",
                  "FILING",
                  "DISCOVERY",
                  "CLIENT_MEETING",
                  "OTHER",
                ].map((t) => (
                  <option value={t} key={t}>
                    {t.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </label>
            {(
              ["time", "zone", "location", "judge", "source", "remind"] as const
            ).map((k, i) => (
              <label className="min-w-0" key={k}>
                {
                  [
                    "Local time",
                    "Time zone (e.g. America/Toronto)",
                    "Courtroom or remote link",
                    "Judge",
                    "Source notice",
                    "Preparation task due",
                  ][i]
                }
                <input
                  className="lf-input"
                  type={
                    k === "time" ? "time" : k === "remind" ? "date" : "text"
                  }
                  value={info[k]}
                  onChange={(e) => setInfo({ ...info, [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
          {same.length > 0 && (
            <label>
              Existing events on this date
              <select
                className="lf-input"
                value={link}
                onChange={(e) => selectLink(e.target.value)}
              >
                <option value="">Choose how to reconcile</option>
                {same.map((d) => (
                  <option key={d.id} value={d.id}>
                    Link to {d.title}
                  </option>
                ))}
                <option value="new">Create a distinct event</option>
              </select>
            </label>
          )}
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
                onChange={(e) => {
                  setDate(e.target.value);
                  selectLink("");
                }}
              />
            </label>
            <button
              className="lf-btn lf-btn-primary"
              disabled={
                !reconciled ||
                (!info.time && !allDay) ||
                !date ||
                !title.trim() ||
                !!(same.length && !link)
              }
              onClick={() =>
                send({
                  action: "confirm",
                  reconciled,
                  allDay,
                  index,
                  date,
                  title,
                  ...info,
                  remind: info.remind || undefined,
                  link: link === "new" ? undefined : link,
                  distinct: link === "new",
                })
              }
            >
              {info.type === "COURT_APPEARANCE"
                ? "Confirm hearing"
                : "Confirm event"}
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
              disabled={!reconciled || reason.trim().length < 3}
              onClick={() =>
                send({ action: "dismiss", index, reason, reconciled })
              }
            >
              Dismiss date
            </button>
          </details>
        </fieldset>
      )}
      <details open={dirty || undefined}>
        <summary className="cursor-pointer font-medium">
          People and documents · Family records and drafts ·{" "}
          {plan.parties.length} related people ·{" "}
          {
            plan.documents.filter(
              (d) => !["Reviewed", "Not applicable"].includes(d.status),
            ).length
          }{" "}
          open items
        </summary>
        <fieldset disabled={busy} className="space-y-3 mt-3 min-w-0">
          <p>
            Current portal access · {m.portalActive ? "Active" : "Inactive"}
            {plan.handoffAt &&
              " · Last recorded by " +
                (users.find((u) => u.id === plan.handoffBy)?.name || "staff") +
                " on " +
                new Date(plan.handoffAt).toLocaleString()}
          </p>
          <label>
            Safe portal handoff · historical record
            <select
              className="lf-input"
              value={plan.handoff || ""}
              onChange={(e) =>
                change({
                  ...plan,
                  handoff: (e.target.value as Plan["handoff"]) || undefined,
                })
              }
            >
              <option value="">Unrecorded</option>
              {[
                "Awaiting client",
                "Identity verified",
                "Access delivered",
                "Access confirmed",
              ].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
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
              {(["aliases", "relationship"] as const).map((k) => (
                <label key={k}>
                  {k === "aliases"
                    ? "Former names (comma-separated)"
                    : "Relationship or related file"}
                  <input
                    className="lf-input"
                    value={p[k] || ""}
                    onChange={(e) =>
                      change({
                        ...plan,
                        parties: plan.parties.map((v, j) =>
                          j === i ? { ...v, [k]: e.target.value } : v,
                        ),
                      })
                    }
                  />
                </label>
              ))}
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
              <label>
                Evidence file
                <select
                  className="lf-input"
                  aria-label={"Evidence file " + (i + 1)}
                  value={doc.documentId || ""}
                  onChange={(e) =>
                    updateDoc(i, {
                      documentId: e.target.value,
                      versionId:
                        docs.find((d) => d.id === e.target.value)
                          ?.currentVersionId || "",
                      status: e.target.value ? "Received" : "Outstanding",
                    })
                  }
                >
                  <option value="">No file linked</option>
                  {docs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Reviewer
                <select
                  className="lf-input"
                  aria-label={"Reviewer " + (i + 1)}
                  value={doc.reviewer || ""}
                  onChange={(e) => updateDoc(i, { reviewer: e.target.value })}
                >
                  <option value="">Unassigned</option>
                  {users.map((u) => (
                    <option value={u.id} key={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Follow-up date
                <input
                  type="date"
                  className="lf-input"
                  aria-label={"Follow-up date " + (i + 1)}
                  value={doc.due || ""}
                  onChange={(e) => updateDoc(i, { due: e.target.value })}
                />
              </label>
              {doc.documentId && (
                <div>
                  <a
                    className="underline"
                    href={"/documents/" + doc.documentId}
                  >
                    Open file
                  </a>
                  {doc.reviewHistory?.map((h) => (
                    <p key={h.version}>
                      Earlier version · {h.status} ·{" "}
                      <a
                        className="underline"
                        href={
                          "/api/v1/documents/" +
                          doc.documentId +
                          "/versions/" +
                          h.version +
                          "/download"
                        }
                      >
                        Download prior file
                      </a>
                    </p>
                  ))}
                  {doc.versionId !==
                    docs.find((d) => d.id === doc.documentId)
                      ?.currentVersionId && (
                    <button
                      className="lf-btn lf-btn-outline"
                      onClick={() =>
                        updateDoc(i, {
                          versionId:
                            docs.find((d) => d.id === doc.documentId)
                              ?.currentVersionId || "",
                          status: "Received",
                        })
                      }
                    >
                      Version changed · review latest
                    </button>
                  )}
                </div>
              )}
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
          <p>
            Dated open disclosures and unverified court orders create follow-up
            tasks. Update the checklist to close them.
          </p>
          {review && <PartyDecision review={review} onChange={setReview} />}
          <FamilyRegister caseId={m.id} plan={plan} change={change} />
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
              onClick={() =>
                send({ action: "save", plan, review: review ?? undefined })
              }
            >
              Save checklist
            </button>
          </div>
        </fieldset>
      </details>
    </section>
  );
}
