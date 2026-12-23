export function formatNaira(kobo: number): string {
  if (!Number.isSafeInteger(kobo)) throw new RangeError(`Not a safe integer: ${kobo}`);
  const neg = kobo < 0;
  const digits = String(Math.abs(kobo)).padStart(3, "0");
  const naira = digits.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}₦${naira}.${digits.slice(-2)}`;
}
