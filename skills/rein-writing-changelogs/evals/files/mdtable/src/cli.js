#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { render } from "./table.js";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const header = args.includes("--header");
const i = args.indexOf("--align");
const align = i >= 0 ? args[i + 1] : "left";
if (!["left", "center", "right"].includes(align)) {
  console.error(`--align takes left, center or right, not ${align}`);
  process.exit(2);
}
const text = readFileSync(file ?? 0, "utf8");
const rows = parse(text, { skip_empty_lines: true });
console.log(render(rows, { header, align }));
