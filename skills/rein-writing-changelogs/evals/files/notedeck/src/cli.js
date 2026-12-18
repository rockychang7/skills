#!/usr/bin/env node
import { preview } from "./preview.js";
import { exportPdf } from "./export.js";

const [cmd, file, ...rest] = process.argv.slice(2);
if (cmd === "preview") preview(file);
else if (cmd === "export" && rest.includes("--pdf")) exportPdf(file);
else { console.error("usage: deck preview <file> | deck export <file> --pdf"); process.exitCode = 2; }
