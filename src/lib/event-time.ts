export function validZone(zone?: string | null) {
  if (!zone || !/^(?:UTC|[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)+)$/.test(zone))
    return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}
export function calendarStart(d: {
  dueDate: Date;
  eventTime?: string | null;
  eventZone?: string | null;
}) {
  const day = d.dueDate.toISOString().slice(0, 10).replaceAll("-", "");
  if (
    d.eventTime &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(d.eventTime) &&
    validZone(d.eventZone)
  ) {
    const prefix =
      d.eventZone === "UTC" ? "DTSTART" : "DTSTART;TZID=" + d.eventZone;
    return (
      prefix +
      ":" +
      day +
      "T" +
      d.eventTime.replace(":", "") +
      "00" +
      (d.eventZone === "UTC" ? "Z" : "")
    );
  }
  return "DTSTART;VALUE=DATE:" + day;
}
