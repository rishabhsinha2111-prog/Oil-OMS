// "Today" in India, as YYYY-MM-DD, regardless of the server's own timezone.
export function todayIST(): string {
  return new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}
export function cleanDate(v: string | null | undefined): string {
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : todayIST();
}
