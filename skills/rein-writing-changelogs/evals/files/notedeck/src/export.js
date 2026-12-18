import { readFileSync, writeFileSync } from "node:fs";
import { marked } from "marked";

// Every card on its own page of one PDF-ready HTML file.
export function exportPdf(file) {
  const cards = readFileSync(file, "utf8").split(/^---$/m).map((c) => `<section class="page">${marked.parse(c)}</section>`);
  writeFileSync(file.replace(/\.md$/, ".pdf.html"), cards.join("\n"));
}
