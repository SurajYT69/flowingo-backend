// Post-build: the landing is static HTML drawn by the kit in public/assets, so React never needs to run in the
// browser. Hydrating it would fight the kit's DOM changes (React error 418), so strip Next's client scripts.
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
for (const f of walk("out").filter((p) => p.endsWith(".html"))) {
  let h = readFileSync(f, "utf8");
  const before = h.length;
  h = h
    .replace(/<script\b[^>]*src="\/_next\/[^"]*"[^>]*><\/script>/g, "")
    .replace(/<script\b[^>]*>(?:(?!<\/script>)[\s\S])*?self\.__next_f[\s\S]*?<\/script>/g, "")
    .replace(/<link\b[^>]*rel="preload"[^>]*as="script"[^>]*>/g, "")
    .replace(/<link\b[^>]*as="script"[^>]*rel="preload"[^>]*>/g, "")
    .replace(/<script\b[^>]*id="_R_"[^>]*>[\s\S]*?<\/script>/g, "");
  writeFileSync(f, h);
  console.log(`strip-next-js: ${f} ${before} -> ${h.length} bytes`);
}
