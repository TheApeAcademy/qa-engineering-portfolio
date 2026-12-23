Write a TypeScript function `parseDuration(input: string): number` that converts a duration string into a whole number of seconds.

Rules:
- The string is one or more parts, each a whole number followed by a unit: `h` (hours), `m` (minutes) or `s` (seconds). Example: `"1h30m"` is 5400, `"45s"` is 45, `"2h5s"` is 7205.
- Units must appear in the order h, m, s, and each unit at most once. `"30m1h"` and `"1h1h"` are invalid.
- Whitespace anywhere is not allowed. Uppercase units are not allowed.
- `"0s"` is valid and returns 0.
- Throw an `Error` for any invalid input, including the empty string, a number without a unit (`"90"`), negative numbers, decimals (`"1.5h"`) and unknown units.
