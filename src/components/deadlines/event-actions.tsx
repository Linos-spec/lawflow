import { useState } from "react";
import { toast } from "sonner";
export type EventInfo = {
  id: string;
  updatedAt: string;
  title: string;
  status: string;
  dueDate: string;
  eventTime: string | null;
  eventZone: string | null;
  eventLocation: string | null;
  eventSource: string | null;
  calendlyEventUri: string | null;
  revisions?: {
    previousDate: string;
    time?: string;
    zone?: string;
    action: string;
    reason: string;
    at: string;
  }[];
};
export function EventActions({
  event: e,
  refresh,
}: {
  event: EventInfo;
  refresh: () => void;
}) {
  const [action, choose] = useState("Reschedule"),
    [busy, working] = useState(false);
  const move = action === "Adjourn" || action === "Reschedule";
  async function apply(form: FormData) {
    working(true);
    const v = Object.fromEntries(form);
    try {
      const res = await fetch("/api/v1/deadlines/" + e.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          updatedAt: e.updatedAt,
          reason: v.reason,
          ...(move
            ? {
                date: v.date,
                time: v.time || undefined,
                zone: v.zone,
                location: v.location,
                source: v.source,
                distinct: !!v.distinct,
                allDay: !!v.allDay,
              }
            : {}),
        }),
      });
      if (!res.ok) return toast.error((await res.json()).error);
      toast.success("Event updated");
      refresh();
    } catch {
      toast.error("Check the event before retrying.");
    } finally {
      working(false);
    }
  }
  return (
    <div className="text-sm w-full">
      <p>
        {[e.status, e.eventTime, e.eventZone, e.eventLocation, e.eventSource]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {e.revisions?.map((r) => (
        <p key={r.at}>
          {r.action} · Previously {r.previousDate.slice(0, 10)} {r.time}{" "}
          {r.zone} · {r.reason}
        </p>
      ))}
      {["PENDING", "OVERDUE"].includes(e.status) && !e.calendlyEventUri && (
        <details>
          <summary className="cursor-pointer underline">Manage event</summary>
          <form
            className="grid gap-2 sm:grid-cols-2"
            onSubmit={(ev) => {
              ev.preventDefault();
              void apply(new FormData(ev.currentTarget));
            }}
          >
            <label>
              Action
              <select
                className="lf-input"
                value={action}
                onChange={(ev) => choose(ev.target.value)}
              >
                {["Reschedule", "Adjourn", "Cancel", "Complete"].map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            <label>
              Reason
              <input
                required
                className="lf-input"
                name="reason"
                minLength={3}
              />
            </label>
            {move && (
              <>
                {(["date", "time", "zone", "location", "source"] as const).map(
                  (f, i) => (
                    <label key={f}>
                      {
                        [
                          "New date",
                          "Local time",
                          "Time zone (e.g. America/Toronto)",
                          "Location",
                          "Notice",
                        ][i]
                      }
                      <input
                        required={!i}
                        type={i === 0 ? "date" : i === 1 ? "time" : "text"}
                        name={f}
                        className="lf-input"
                        defaultValue={
                          [
                            e.dueDate.slice(0, 10),
                            e.eventTime,
                            e.eventZone,
                            e.eventLocation,
                            e.eventSource,
                          ][i] || ""
                        }
                      />
                    </label>
                  ),
                )}
                <label>
                  <input type="checkbox" name="allDay" /> Verified all-day event
                </label>
                <label>
                  <input type="checkbox" name="distinct" /> Distinct from other
                  events on this day
                </label>
              </>
            )}
            <button className="lf-btn lf-btn-primary" disabled={busy}>
              Apply event change
            </button>
          </form>
        </details>
      )}
    </div>
  );
}
