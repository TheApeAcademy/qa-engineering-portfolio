Write a TypeScript function `addBusinessDays(date: string, days: number, holidays: string[] = []): string`.

Rules:
- Dates are ISO calendar dates `YYYY-MM-DD` (no time). Work in UTC so the result never depends on the machine's time zone.
- Business days are Monday to Friday, excluding any date listed in `holidays`.
- Move forward by `days` business days (backward if negative). Counting starts from the next day, so adding 1 to a Friday gives the next Monday, and adding 1 to a Saturday also gives Monday.
- `days = 0` returns the start date unchanged, even if it is a weekend or holiday.
- Return the result as `YYYY-MM-DD`.
- Throw an `Error` if `date` or any holiday is not a real calendar date in that format (`"2026-02-30"` is invalid), or if `days` is not an integer.
