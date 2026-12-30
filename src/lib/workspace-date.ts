// Deadlines are civil dates stored at UTC midnight. Use the viewer's day
// boundary, including in negative offsets where the UTC date is tomorrow.
export function workspaceDay(now = new Date()) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}
export function dayBoundary(input: string | null) {
  if (input && /^\d{4}-\d\d-\d\d$/.test(input)) {
    const value = new Date(input);
    if (
      Number.isFinite(value.getTime()) &&
      value.toISOString().startsWith(input)
    )
      return value;
  }
  return new Date(new Date().toISOString().slice(0, 10));
}
