Write a TypeScript function `formatNaira(kobo: number): string` that formats an amount given in kobo (100 kobo = 1 naira) as a naira string.

Rules:
- Always two decimal places and comma thousands separators: `123456` is `"₦1,234.56"`, `5` is `"₦0.05"`, `100000000` is `"₦1,000,000.00"`.
- Negative amounts put the minus sign before the symbol: `-250` is `"-₦2.50"`.
- Zero is `"₦0.00"` (never `"-₦0.00"`, even for `-0`).
- Throw a `RangeError` if `kobo` is not a safe integer (decimals, NaN, Infinity, or beyond Number.MAX_SAFE_INTEGER).
- Do not use floating-point division to get the naira part; results must be exact for every safe integer.
