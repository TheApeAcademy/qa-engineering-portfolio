function parse(d: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!m) throw new Error(`Invalid date: ${d}`);
  const t = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!);
  if (new Date(t).toISOString().slice(0, 10) !== d) throw new Error(`Invalid date: ${d}`);
  return t;
}
export function addBusinessDays(date: string, days: number, holidays: string[] = []): string {
  let t = parse(date);
  const hol = new Set(holidays.map((h) => (parse(h), h)));
  if (!Number.isInteger(days)) throw new Error("days must be an integer");
  const step = Math.sign(days);
  let left = Math.abs(days);
  while (left > 0) {
    t += step * 86_400_000;
    const d = new Date(t);
    const iso = d.toISOString().slice(0, 10);
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6 && !hol.has(iso)) left--;
  }
  return new Date(t).toISOString().slice(0, 10);
}
