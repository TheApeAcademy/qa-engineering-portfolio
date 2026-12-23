Write a TypeScript function `normaliseNgPhone(input: string): string | null` that normalises a Nigerian mobile number to the international format `+234XXXXXXXXXX` (13 characters), or returns `null` if it is not valid.

Rules:
- Accept these forms: `08031234567` (local, 11 digits), `+2348031234567`, and `2348031234567`.
- Spaces, hyphens and one pair of parentheses around any group may appear anywhere and are ignored, e.g. `"0803 123 4567"`, `"+234 (803) 123-4567"`.
- After the country code (or after the leading 0 of the local form), the number must be exactly 10 digits and must start with 70, 80, 81, 90 or 91.
- Anything else returns `null`: other prefixes (`0703...` is valid but `0603...` is not), wrong length, letters, a `+` anywhere except the start, `+0803...`, or an empty string.
