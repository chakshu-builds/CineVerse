/** Format an integer paise amount as an Indian Rupee string (e.g. `₹369`). */
export function formatInrFromPaise(paise: number): string {
  const rupees = Math.round(paise / 100);
  return `₹${rupees.toLocaleString("en-IN")}`;
}

/** Format an ISO date string (`YYYY-MM-DD`) in `Asia/Kolkata` display format. */
export function formatShowDate(dateStr: string): string {
  const parsed = new Date(`${dateStr}T00:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(parsed);
}

/** Format a 24-hour time string (`HH:mm`) into 12-hour `h:mm AM/PM`. */
export function formatShowTime(time24: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time24.trim());
  if (!m) return time24;
  const h24 = Number(m[1]);
  const mins = m[2];
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mins} ${suffix}`;
}

export function formatRuntime(minutes: number | null | undefined): string | null {
  if (!minutes || minutes <= 0) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
