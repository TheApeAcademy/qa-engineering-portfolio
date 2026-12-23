const RE = /^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;
const V: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
export function romanToInt(numeral: string): number {
  if (!numeral || !RE.test(numeral)) throw new Error(`Invalid numeral: ${numeral}`);
  let total = 0;
  for (let i = 0; i < numeral.length; i++) {
    const cur = V[numeral[i]!]!, next = V[numeral[i + 1] ?? ""] ?? 0;
    total += cur < next ? -cur : cur;
  }
  return total;
}
