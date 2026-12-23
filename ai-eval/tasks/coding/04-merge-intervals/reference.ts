export function mergeIntervals(intervals: Array<[number, number]>): Array<[number, number]> {
  for (const [s, e] of intervals) {
    if (!Number.isFinite(s) || !Number.isFinite(e) || s > e) throw new Error(`Invalid interval [${s}, ${e}]`);
  }
  const sorted = intervals.filter(([s, e]) => s < e).map(([s, e]) => [s, e] as [number, number]).sort((a, b) => a[0] - b[0]);
  const out: Array<[number, number]> = [];
  for (const [s, e] of sorted) {
    const last = out[out.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}
