// After "next build" on Windows: Next writes the prefetch files as "__next.planner/__PAGE__.txt", but the browser asks for "__next.planner.__PAGE__.txt".
// Without this every screen makes several failing requests and no page is ready before it is tapped.
import { copyFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../out/", import.meta.url));
let fixed = 0;
function flatten(dir, name, to) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) flatten(join(dir, e.name), `${name}.${e.name}`, to);
    else { const file = join(to, `${name}.${e.name}`); if (!existsSync(file)) { copyFileSync(join(dir, e.name), file); fixed++; } }
  }
}
function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory() || e.name === "_next") continue;
    if (e.name.startsWith("__next.")) flatten(join(dir, e.name), e.name, dir); else walk(join(dir, e.name));
  }
}
if (existsSync(OUT)) walk(OUT);
console.log(`Prefetch files put in place: ${fixed}`);
