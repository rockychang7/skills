import { existsSync } from "node:fs";
import { join } from "node:path";

export function doctor(project) {
  if (!existsSync(join(project, ".relay"))) {
    console.log("broken: no .relay folder. Run `relay init`.");
    return 1;
  }
  console.log("ok");
  return 0;
}
