import { readdirSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
for (const dir of [".", "api", "public", "scripts", "tests", ".vscode"]) {
  for (const file of readdirSync(dir)) {
    const path = join(dir, file);
    if (file.endsWith(".js")) execFileSync(process.execPath, ["--check", path]);
    if (file.endsWith(".json")) JSON.parse(readFileSync(path, "utf8"));
  }
}
console.log("JavaScript syntax and JSON checks passed.");
