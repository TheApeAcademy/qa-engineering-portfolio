export function normaliseNgPhone(input: string): string | null {
  if ((input.match(/\(/g) ?? []).length > 1 || (input.match(/\)/g) ?? []).length > 1) return null;
  const s = input.replace(/[\s\-()]/g, "");
  const m = /^(?:\+234|234|0)((?:70|80|81|90|91)\d{8})$/.exec(s);
  return m ? `+234${m[1]}` : null;
}
