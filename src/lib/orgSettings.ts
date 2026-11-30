// Shared by the org account settings page (client) and its server actions.

/** "3 days ago", "just now"; for the "Last updated" pills. */
export function relativeTime(iso: string | null, now = Date.now()) {
  if (!iso) return null;
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return "just now";
  const units: [number, string][] = [[60, "min"], [3600, "h"], [86400, "d"], [2592000, "mo"], [31536000, "y"]];
  let unit = units[0];
  for (const candidate of units) if (seconds >= candidate[0]) unit = candidate;
  return `${Math.floor(seconds / unit[0])}${unit[1]} ago`;
}
