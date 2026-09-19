// Removes macOS-style "name 2.ext" copies that appear under generated
// directories when `next build` runs while `next dev` is up (see
// docs/notes/2026-09-19-duplicate-generated-files.md). Only touches
// generated output, and only a copy whose original still exists.
import { readdirSync, rmSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";

const roots = [".next", "src/generated", "dist"];
const pattern = /^(.*) (\d+)(\.[^.]+)?$/;
let removed = 0;

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) { walk(path); continue; }
    const m = name.match(pattern);
    if (!m) continue;
    const original = join(dir, `${m[1]}${m[3] ?? ""}`);
    if (!existsSync(original)) continue;
    rmSync(path); removed++;
    if (process.argv.includes("--verbose")) console.log(`removed ${path}`);
  }
}
for (const root of roots) if (existsSync(root)) walk(root);
console.log(`[clean-duplicates] removed ${removed} duplicate file(s)`);

// Source files are never deleted automatically: list them so a human decides.
const suspicious = [];
(function list(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (path.startsWith("src/generated")) continue;
    if (statSync(path).isDirectory()) list(path);
    else if (pattern.test(name) && existsSync(join(dir, name.replace(pattern, "$1$3")))) suspicious.push(path);
  }
})("src");
if (suspicious.length) console.log(`[clean-duplicates] duplicates under src/ left for review:\n  ${suspicious.join("\n  ")}`);
