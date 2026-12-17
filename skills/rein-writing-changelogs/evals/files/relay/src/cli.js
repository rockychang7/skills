#!/usr/bin/env node
import { init } from "./init.js";
import { doctor } from "./doctor.js";

const [cmd, ...rest] = process.argv.slice(2);
if (rest.includes("--host")) {
  console.error("--host is gone: relay finds your AI tools by itself. Run `relay init` without it.");
  process.exit(2);
}
if (cmd === "init") process.exitCode = init(process.cwd());
else if (cmd === "doctor") process.exitCode = doctor(process.cwd());
else { console.error("usage: relay init | relay doctor"); process.exitCode = 2; }
