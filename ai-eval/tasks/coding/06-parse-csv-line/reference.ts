export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (true) {
    let field = "";
    if (line[i] === '"') {
      i++;
      while (true) {
        if (i >= line.length) throw new Error("Unclosed quote");
        if (line[i] === '"') {
          if (line[i + 1] === '"') { field += '"'; i += 2; continue; }
          i++; break;
        }
        field += line[i++];
      }
      if (i < line.length && line[i] !== ",") throw new Error("Characters after closing quote");
    } else {
      while (i < line.length && line[i] !== ",") {
        if (line[i] === '"') throw new Error("Quote inside unquoted field");
        field += line[i++];
      }
    }
    out.push(field);
    if (i >= line.length) return out;
    i++;
  }
}
