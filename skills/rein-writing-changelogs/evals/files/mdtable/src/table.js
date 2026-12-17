const MARK = { left: ":---", center: ":---:", right: "---:" };
const cell = (s) => String(s).replace(/\|/g, "\\|");

export function render(rows, { header = false, align = "left" } = {}) {
  if (rows.length === 0) return "";
  const width = Math.max(...rows.map((r) => r.length));
  const line = (r) => "| " + Array.from({ length: width }, (_, k) => cell(r[k] ?? "")).join(" | ") + " |";
  const head = header ? rows[0] : Array.from({ length: width }, () => "");
  const body = header ? rows.slice(1) : rows;
  const sep = "| " + Array.from({ length: width }, () => MARK[align]).join(" | ") + " |";
  return [line(head), sep, ...body.map(line)].join("\n");
}
