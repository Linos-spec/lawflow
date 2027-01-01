import {
  cautious,
  emailBlocked,
  unverified,
  type Safety,
  type ContactInfo,
} from "@/lib/contact-safety";
export function ContactFields({
  value,
  onChange,
}: {
  value: Safety;
  onChange: (s: Safety) => void;
}) {
  const portal = value.preferredContactMethod === "PORTAL";
  return (
    <fieldset className="min-w-0 space-y-3 text-sm">
      <legend className="font-semibold">Safe contact preferences</legend>
      <label className="block">
        Preferred channel
        <select
          className="lf-input"
          value={value.preferredContactMethod}
          onChange={(e) =>
            onChange({
              ...value,
              ...(e.target.value === "PORTAL"
                ? {
                    permitEmail: false,
                    permitVoicemail: false,
                    permitText: false,
                  }
                : {}),
              preferredContactMethod: e.target.value,
            })
          }
        >
          {!value.preferredContactMethod && (
            <option value="">Unspecified</option>
          )}
          <option value="PORTAL">Portal only</option>
          <option value="EMAIL">Email</option>
          <option value="MOBILE_PHONE">Mobile phone</option>
          <option value="WORK_PHONE">Work phone</option>
          <option value="HOME_PHONE">Home phone</option>
          <option value="MAIL">Mail</option>
        </select>
      </label>
      {portal ? (
        <p>
          Do not call, text or email. Arrange portal access through a safe
          channel. This form does not create a portal.
        </p>
      ) : (
        <>
          <p>
            Only check channels that are safe. Leave email unchecked for a
            shared or unsafe inbox.
          </p>
          {(["permitEmail", "permitVoicemail", "permitText"] as const).map(
            (key, i) => (
              <label className="flex items-center gap-2" key={key}>
                <input
                  type="checkbox"
                  checked={value[key]}
                  onChange={(e) =>
                    onChange({ ...value, [key]: e.target.checked })
                  }
                />
                {
                  [
                    "Email is safe",
                    "Voicemail is safe",
                    "Text messages are safe",
                  ][i]
                }
              </label>
            ),
          )}
        </>
      )}
      <label className="block">
        Safe contact hours and time zone
        <input
          className="lf-input"
          maxLength={150}
          value={value.bestTimeToContact}
          onChange={(e) =>
            onChange({ ...value, bestTimeToContact: e.target.value })
          }
        />
      </label>
      <label className="block">
        Contact restrictions
        <input
          className="lf-input"
          maxLength={500}
          value={value.communicationRestrictions}
          onChange={(e) =>
            onChange({ ...value, communicationRestrictions: e.target.value })
          }
        />
      </label>
    </fieldset>
  );
}
export function ContactNotice({ client: c }: { client: ContactInfo }) {
  const portal = c.preferredContactMethod === "PORTAL";
  if (unverified(c))
    return (
      <aside className="lf-card p-3 mb-3 text-sm no-print">
        Contact permissions need verification. Email blocked. Confirm safe
        channels in the client profile before any outreach.
      </aside>
    );
  if (
    !c.preferredContactMethod &&
    !c.bestTimeToContact &&
    !c.communicationRestrictions &&
    c.permitEmail !== false &&
    c.permitVoicemail !== false &&
    c.permitText !== false
  )
    return null;
  return (
    <aside
      className="lf-card p-3 mb-3 text-sm break-words no-print"
      aria-label="Contact preferences"
    >
      <strong>
        {portal
          ? "Portal only"
          : c.preferredContactMethod?.replaceAll("_", " ") ||
            "Contact preferences"}
      </strong>{" "}
      · {emailBlocked(c) ? "Email blocked" : "Email allowed"} ·{" "}
      {portal || !c.permitVoicemail ? "No voicemail" : "Voicemail allowed"} ·{" "}
      {portal || !c.permitText ? "No texts" : "Texts allowed"}
      {c.bestTimeToContact && <p>Safe hours · {c.bestTimeToContact}</p>}
      {c.communicationRestrictions && <p>{c.communicationRestrictions}</p>}
      {portal && (
        <p>
          Use the case Communications tab. Share access only through a verified
          safe channel.
        </p>
      )}
    </aside>
  );
}
export function FamilyIntake({
  value,
  onChange,
}: {
  value: typeof initialIntake;
  onChange: (v: typeof initialIntake) => void;
}) {
  return (
    <div className="space-y-3">
      <label className="block text-sm">
        Family matter
        <select
          className="lf-input"
          value={value.familyMatter}
          onChange={(e) => onChange({ ...value, familyMatter: e.target.value })}
        >
          {[
            "Divorce",
            "Child custody",
            "Child support",
            "Adoption",
            "Other",
          ].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        Upcoming hearing or important dates (one per line)
        <textarea
          className="lf-input"
          maxLength={500}
          value={value.importantDates}
          onChange={(e) =>
            onChange({ ...value, importantDates: e.target.value })
          }
        />
      </label>
      <label>
        Former names and aliases (comma-separated)
        <input
          className="lf-input"
          value={value.aliases}
          onChange={(e) => onChange({ ...value, aliases: e.target.value })}
        />
      </label>
      <ContactFields
        value={value.contact}
        onChange={(contact) => onChange({ ...value, contact })}
      />
    </div>
  );
}
export const initialIntake = {
  aliases: "",
  familyMatter: "Other",
  importantDates: "",
  contact: cautious,
};
export function intakeFields({
  aliases,
  familyMatter,
  importantDates,
  contact,
}: typeof initialIntake) {
  const { preferredContactMethod, ...contactSafety } = contact;
  return {
    aliases: aliases
      .split(",")
      .map((n) => n.trim())
      .filter(Boolean),
    familyMatter,
    importantDates,
    preferredContactMethod,
    contactSafety,
  };
}
