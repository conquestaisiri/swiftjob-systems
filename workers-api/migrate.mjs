// Runs SQL migrations against a Neon database.
// Usage: DATABASE_URL=<neon-connection-string> node migrate.mjs [path/to/migration.sql]
//
// With no file argument, applies every migrations/*.sql file in lexical
// order (the zero-padded prefixes make lexical = numeric). With an argument,
// applies only that file. Either way the run is fail-fast per file below.
//
// Fail-fast: the first failing statement stops the run and the process exits
// nonzero, so a half-applied file is never silently continued past. There is
// no applied-migrations ledger table; every file must stay idempotent
// (CREATE INDEX/TABLE IF NOT EXISTS, ADD COLUMN IF NOT EXISTS, ...), which
// makes a re-run safe. The one exception tolerated here is 001's
// CREATE TYPE application_status: Postgres has no IF NOT EXISTS for types,
// so an "already exists" (42P06) error on that statement alone is logged as
// a skip instead of failing an otherwise idempotent re-run. Every other
// error stops the run.
import { readFileSync, readdirSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { neon } from "@neondatabase/serverless";

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error("ERROR: DATABASE_URL environment variable is required.");
  console.error('Example: DATABASE_URL="postgresql://..." node migrate.mjs');
  process.exit(1);
}

const fileArg = process.argv[2];
const migrationsDir = fileURLToPath(new URL("./migrations/", import.meta.url));
let files;
if (fileArg) {
  files = [resolve(fileArg)];
} else {
  const names = readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  if (names.length === 0) {
    console.error(`ERROR: no .sql migration files found in ${migrationsDir}`);
    process.exit(1);
  }
  files = names.map((name) => join(migrationsDir, name));
}

// Split on top-level ";" only, respecting single-quoted strings, -- line
// comments, /* */ block comments, and dollar-quoted blocks ($$...$$,
// $do$...$do$). DO blocks in migrations contain internal semicolons that
// must not be treated as statement boundaries.
function splitStatements(text) {
  const statements = [];
  let current = "";
  let dollarTag = null;
  let inSingleQuote = false;
  let inLineComment = false;
  let inBlockComment = false;
  for (let i = 0; i < text.length; ) {
    const ch = text[i];
    const next = text[i + 1] ?? "";
    if (inLineComment) {
      current += ch;
      if (ch === "\n") inLineComment = false;
      i++;
      continue;
    }
    if (inBlockComment) {
      current += ch;
      if (ch === "*" && next === "/") {
        current += next;
        i += 2;
        inBlockComment = false;
        continue;
      }
      i++;
      continue;
    }
    if (dollarTag) {
      if (text.startsWith(dollarTag, i)) {
        current += dollarTag;
        i += dollarTag.length;
        dollarTag = null;
        continue;
      }
      current += ch;
      i++;
      continue;
    }
    if (inSingleQuote) {
      current += ch;
      if (ch === "'") {
        if (next === "'") {
          current += next;
          i += 2;
          continue;
        }
        inSingleQuote = false;
      }
      i++;
      continue;
    }
    if (ch === "-" && next === "-") {
      inLineComment = true;
      current += ch;
      i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlockComment = true;
      current += ch;
      i++;
      continue;
    }
    if (ch === "'") {
      inSingleQuote = true;
      current += ch;
      i++;
      continue;
    }
    if (ch === "$") {
      const tag = /^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/.exec(text.slice(i));
      if (tag) {
        dollarTag = tag[0];
        current += dollarTag;
        i += dollarTag.length;
        continue;
      }
    }
    if (ch === ";") {
      current += ch;
      statements.push(current);
      current = "";
      i++;
      continue;
    }
    current += ch;
    i++;
  }
  if (current.trim()) statements.push(current);
  return statements;
}

function isEffectivelyEmpty(statement) {
  const withoutLineComments = statement
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  return withoutLineComments.replace(/;/g, "").trim().length === 0;
}

function isDuplicateTypeError(error, statement) {
  const head = statement
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .trim()
    .toUpperCase();
  if (!head.startsWith("CREATE TYPE")) return false;
  const detail = `${error?.code ?? ""} ${error?.message ?? error}`;
  return error?.code === "42P06" || /already exists/i.test(detail);
}

const sqlClient = neon(DATABASE_URL);

for (let fileIndex = 0; fileIndex < files.length; fileIndex++) {
  const file = files[fileIndex];
  const fileName = basename(file);
  const position = `${fileIndex + 1}/${files.length}`;
  const sql = readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  const statements = splitStatements(sql).filter((s) => !isEffectivelyEmpty(s));

  console.log(`Applying migration ${position}: ${fileName} (${statements.length} statements)`);

  let ok = 0;
  let skipped = 0;
  for (const statement of statements) {
    try {
      await sqlClient(statement);
      ok++;
    } catch (err) {
      if (isDuplicateTypeError(err, statement)) {
        skipped++;
        console.log(`  SKIP (already exists): ${statement.split("\n").filter((line) => !line.trim().startsWith("--")).join(" ").trim().slice(0, 80)}`);
        continue;
      }
      console.error(`FAIL: migration ${fileName} stopped on first error.`);
      console.error(`  Statement: ${statement.trim().slice(0, 200)}`);
      console.error(`  Error: ${err.message}`);
      console.error(`Applied ${ok} succeeded, ${skipped} skipped before the failure in ${fileName}. Fix the error and re-run; files are idempotent.`);
      process.exit(1);
    }
  }

  console.log(`Applied migration ${position}: ${fileName} (${ok} succeeded, ${skipped} skipped).`);
}

console.log(`All migrations applied: ${files.length} file(s) in order.`);
