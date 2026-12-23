Write a TypeScript function `slugify(title: string, maxLength = 60): string` that turns a title into a URL slug.

Rules:
- Lowercase the result. Remove accents by decomposing characters and dropping combining marks: `"Café Déjà Vu"` gives `"cafe-deja-vu"`.
- Keep only ASCII letters `a-z` and digits `0-9`. Every run of other characters becomes a single hyphen. No leading or trailing hyphens.
- `&` becomes the word `and` (with hyphens around it as needed): `"Salt & Pepper"` gives `"salt-and-pepper"`.
- If the slug is longer than `maxLength`, cut it to at most `maxLength` characters at a hyphen boundary so no word is split, then remove any trailing hyphen. If the first word alone is longer than `maxLength`, cut that word to exactly `maxLength` characters.
- If nothing is left (for example `"!!!"` or `"日本"`), return `"untitled"`.
