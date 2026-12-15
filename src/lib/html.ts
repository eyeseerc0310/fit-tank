/* Tiny HTML templating: every interpolated value is escaped unless it is
   already an Html value (from html`` or raw()). Arrays are joined. */
export class Html {
  constructor(readonly s: string) {}
  toString(): string { return this.s; }
}
export const raw = (s: string): Html => new Html(s);
export const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function part(v: unknown): string {
  if (v == null || v === false || v === true) return '';
  if (v instanceof Html) return v.s;
  if (Array.isArray(v)) return v.map(part).join('');
  return esc(v);
}
export function html(strings: TemplateStringsArray, ...vals: unknown[]): Html {
  let out = strings[0];
  for (let i = 0; i < vals.length; i++) out += part(vals[i]) + strings[i + 1];
  return new Html(out);
}
