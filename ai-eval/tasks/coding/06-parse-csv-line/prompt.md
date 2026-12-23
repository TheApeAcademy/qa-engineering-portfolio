Write a TypeScript function `parseCsvLine(line: string): string[]` that splits one line of CSV (RFC 4180 style) into fields.

Rules:
- Fields are separated by commas. An empty line is one empty field: `""` gives `[""]`. `"a,,b"` gives `["a", "", "b"]` and `"a,"` gives `["a", ""]`.
- A field may be wrapped in double quotes. Inside quotes, commas are literal and a doubled quote `""` stands for one `"`: `'"a,b","say ""hi"""'` gives `["a,b", 'say "hi"']`.
- Spaces are kept exactly as they are; do not trim.
- A quote may only open a field at its very start. Throw an `Error` for malformed input: an unclosed quote, a quote inside an unquoted field (`'ab"c'`), or characters after a closing quote before the next comma (`'"ab"c'`).
- The line contains no newline characters.
