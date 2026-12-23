export function slugify(title: string, maxLength = 60): string {
  let s = title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ");
  s = s.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (s.length > maxLength) {
    const cut = s.slice(0, maxLength + 1);
    const idx = cut.lastIndexOf("-");
    s = idx > 0 ? s.slice(0, idx) : s.slice(0, maxLength);
    s = s.replace(/-+$/g, "");
  }
  return s || "untitled";
}
