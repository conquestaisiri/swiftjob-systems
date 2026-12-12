// Encoding guard: fail if any scanned file starts with a UTF-8 BOM
// (EF BB BF) or contains the Unicode replacement character (U+FFFD) or
// common double-encoded UTF-8 sequences. Run before committing:
//   node scripts/check-encoding.mjs
// Exit codes: 0 = clean, 1 = mojibake and/or BOM found.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(import.meta.url), "..", "..");
const roots = [
  join(root, "artifacts/swiftjob-systems/src"),
  join(root, "artifacts/swiftjob-systems/index.html"),
  join(root, "workers-api/src"),
  join(root, "workers-api/migrations"),
  join(root, "shared"),
];
// U+FFFD, plus UTF-8-as-Latin1 artifacts for en dash / em dash / curly quotes.
const BAD = /�|Ã.|â€|Â.|â€™|â€œ|â€|â€“|â€¦/g;
const EXTS = /\.(ts|tsx|js|mjs|css|html|md|json|sql)$/;

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (EXTS.test(name)) yield p;
  }
}

let problems = 0;
for (const target of roots) {
  const files = statSync(target).isDirectory() ? walk(target) : [target];
  for (const file of files) {
    const buf = readFileSync(file);
    // UTF-8 BOM: EF BB BF at offset 0 (reported separately from mojibake).
    const hasBom =
      buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
    if (hasBom) {
      problems += 1;
      console.error(
        `${relative(root, file)}: UTF-8 BOM present (EF BB BF) — re-save as UTF-8 without BOM`,
      );
    }
    const text = buf.toString("utf8");
    const hits = text.match(BAD);
    if (hits) {
      problems += 1;
      console.error(
        `${relative(root, file)}: ${hits.length} suspicious sequence(s): ${[...new Set(hits)].join(", ")}`,
      );
    }
  }
}
if (problems > 0) {
  console.error(`Encoding check FAILED in ${problems} file(s). Re-save as UTF-8.`);
  process.exit(1);
}
console.log("Encoding check passed: no mojibake or BOM found.");
