Write a TypeScript function `roundHalfEven(value: string, decimals: number): string` that rounds a decimal number given as a string, using round-half-to-even (banker's rounding).

Rules:
- `value` is a plain decimal string: optional `-`, digits, optional `.` and digits (`"2.675"`, `"-0.5"`, `"12"`). Throw an `Error` for anything else (exponents, `+`, empty, `"1."`, `".5"`).
- `decimals` is an integer from 0 to 10; throw a `RangeError` otherwise.
- Round exactly as written in decimal: `"2.675"` to 2 places is `"2.68"` (the 7 is odd, so the tie rounds up to the even 8), `"2.665"` is `"2.66"`, `"0.125"` to 2 places is `"0.12"`, `"2.5"` to 0 places is `"2"`, `"3.5"` is `"4"`. Only an exact tie (the dropped digits are exactly 5 followed by zeros) rounds to even; anything above the tie rounds away from zero.
- Return exactly `decimals` digits after the point (no point when decimals is 0). Never return `"-0"` or `"-0.00"`: a result that rounds to zero has no sign.
- Do not convert to a JavaScript number; values may have more digits than a double can hold.
