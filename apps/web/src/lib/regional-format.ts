import type { UserPreferences } from "@meetstack/contracts";

type RegionalPreferences = Pick<
  UserPreferences,
  "language" | "timezone" | "dateFormat" | "timeFormat"
>;

export function formatRegionalDateTime(
  value: Date | string | number,
  preferences: RegionalPreferences,
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  try {
    const dateParts = new Intl.DateTimeFormat(preferences.language, {
      timeZone: preferences.timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const parts = Object.fromEntries(
      dateParts.map((part) => [part.type, part.value]),
    );
    const formattedDate =
      preferences.dateFormat === "MM/DD/YYYY"
        ? `${parts.month}/${parts.day}/${parts.year}`
        : preferences.dateFormat === "YYYY-MM-DD"
          ? `${parts.year}-${parts.month}-${parts.day}`
          : `${parts.day}/${parts.month}/${parts.year}`;
    const formattedTime = new Intl.DateTimeFormat(preferences.language, {
      timeZone: preferences.timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: preferences.timeFormat === "12h",
    }).format(date);
    return `${formattedDate} ${formattedTime}`;
  } catch {
    return date.toISOString();
  }
}
