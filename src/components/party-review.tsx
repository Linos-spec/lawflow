export type PartyReview = {
  version: string;
  matches: string[];
  direct: boolean;
  allowed: boolean;
  decision: string;
  note: string;
};
export function PartyDecision({
  review: r,
  onChange,
}: {
  review: PartyReview;
  onChange: (v: PartyReview) => void;
}) {
  return (
    <section className="border rounded p-3 space-y-2" role="alert">
      <strong>Changes held for conflict review</strong>
      {r.matches.map((m, i) => (
        <p key={i}>{m}</p>
      ))}
      {r.allowed ? (
        <>
          <label>
            Party decision
            <select
              className="lf-input"
              value={r.decision}
              onChange={(e) => onChange({ ...r, decision: e.target.value })}
            >
              <option value="">Keep on hold</option>
              {!r.direct && <option value="CLEAR">Clear after review</option>}
              <option value="WAIVED">Record approved waiver</option>
            </select>
          </label>
          <label>
            Reason for party decision
            <textarea
              className="lf-input"
              value={r.note}
              onChange={(e) => onChange({ ...r, note: e.target.value })}
            />
          </label>
          <p>Save again to record the decision and apply the changes.</p>
        </>
      ) : (
        <p>
          Ask an administrator or partner to review the proposed changes before
          proceeding.
        </p>
      )}
    </section>
  );
}
