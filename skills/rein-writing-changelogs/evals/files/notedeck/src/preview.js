import { readFileSync } from "node:fs";
import { marked } from "marked";

// Tables keep their own width, so a card with a table no longer pushes the preview out of line.
export function preview(file) {
  const html = marked.parse(readFileSync(file, "utf8"));
  console.log(`<div class="card" style="overflow-x:auto">${html}</div>`);
}
