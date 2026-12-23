export function roundHalfEven(value: string, decimals: number): string {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 10) throw new RangeError("decimals must be 0-10");
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value);
  if (!m) throw new Error(`Invalid number: ${value}`);
  const neg = m[1] === "-";
  const intPart = m[2]!;
  const frac = (m[3] ?? "").padEnd(decimals, "0");
  const kept = frac.slice(0, decimals);
  const dropped = frac.slice(decimals);
  let digits = BigInt(intPart + kept);
  if (dropped.length) {
    const first = dropped[0]!;
    const restZero = /^0*$/.test(dropped.slice(1));
    if (first > "5" || (first === "5" && !restZero) || (first === "5" && restZero && digits % 2n === 1n)) digits += 1n;
  }
  let s = digits.toString().padStart(decimals + 1, "0");
  if (decimals) s = `${s.slice(0, -decimals)}.${s.slice(-decimals)}`;
  return neg && digits !== 0n ? `-${s}` : s;
}
