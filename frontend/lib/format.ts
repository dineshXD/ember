/** Display helpers that don't belong to the API client. */
const ROAST_LABELS: Record<string, string> = {
  light: "Light",
  medium: "Medium",
  "medium-dark": "Medium-Dark",
  dark: "Dark",
};

/** "light" → "Light". Falls back to the raw value if it's something new. */
export function roastLabel(level: string): string {
  return ROAST_LABELS[level] ?? level;
}
