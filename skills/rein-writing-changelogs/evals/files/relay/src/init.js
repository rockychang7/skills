import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const TOOLS = { claude: ".claude", codex: ".codex" };

export function init(project) {
  if (!existsSync(project) || readdirSync(project).length === 0) {
    console.log("Empty project: nothing to connect yet.");
    return 0;
  }
  for (const [name, dir] of Object.entries(TOOLS)) {
    if (existsSync(join(homedir(), dir))) {
      mkdirSync(join(project, ".relay", name), { recursive: true });
      console.log(`connected ${name}`);
    }
  }
  return 0;
}
