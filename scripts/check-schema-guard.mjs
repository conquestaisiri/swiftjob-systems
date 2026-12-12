// Schema-guard equivalence check: the hand-maintained REQUIRED_COLUMNS
// constant in workers-api/src/services/schema.ts and the inline SQL column
// list in verifySchema() must describe exactly the same table.column set,
// and every REQUIRED_TABLES entry must be created by some migration file.
// Run before committing:
//   node scripts/check-schema-guard.mjs
// Exit codes: 0 = guard lists in sync, 1 = drift, missing CREATE, or a
// list that could not be parsed (a silent no-op parse must never pass).
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(import.meta.url), "..", "..");
const guardPath = join(root, "workers-api/src/services/schema.ts");
const migrationsDir = join(root, "workers-api/migrations");
const guardRel = relative(root, guardPath);

function fail(message) {
  console.error(`Schema-guard check FAILED: ${message}`);
  process.exit(1);
}

function parseStringList(block, label) {
  return [...block.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
}

const guardText = readFileSync(guardPath, "utf8").replace(/^\uFEFF/, "");

// --- REQUIRED_COLUMNS constant: pairs of ["table", "column"] ---
const columnsBlock = /const REQUIRED_COLUMNS = \[([\s\S]*?)\] as const;/.exec(
  guardText,
)?.[1];
if (columnsBlock === undefined) {
  fail(`could not parse REQUIRED_COLUMNS in ${guardRel}`);
}
const constColumns = [
  ...columnsBlock.matchAll(/\[\s*"([^"]+)"\s*,\s*"([^"]+)"\s*\]/g),
].map((match) => `${match[1]}.${match[2]}`);
if (constColumns.length === 0) {
  fail(`REQUIRED_COLUMNS parsed as empty in ${guardRel}`);
}

// --- Inline SQL list inside verifySchema(): single-column '=' clauses and
// multi-column IN (...) clauses keyed by table_name / column_name ---
const sqlColumns = [];
for (const match of guardText.matchAll(
  /table_name\s*=\s*'([^']+)'\s+AND\s+column_name\s*=\s*'([^']+)'/g,
)) {
  sqlColumns.push(`${match[1]}.${match[2]}`);
}
for (const match of guardText.matchAll(
  /table_name\s*=\s*'([^']+)'\s+AND\s+column_name\s+IN\s*\(([^)]*)\)/g,
)) {
  for (const column of parseStringList(
    match[2].replace(/'/g, '"'),
    "inline SQL column list",
  )) {
    sqlColumns.push(`${match[1]}.${column}`);
  }
}
if (sqlColumns.length === 0) {
  fail(`inline SQL column list in ${guardRel} parsed as empty`);
}

function duplicates(values) {
  const seen = new Set();
  const dupes = new Set();
  for (const value of values) {
    if (seen.has(value)) dupes.add(value);
    seen.add(value);
  }
  return [...dupes].sort();
}

const constDupes = duplicates(constColumns);
const sqlDupes = duplicates(sqlColumns);
if (constDupes.length) {
  fail(`REQUIRED_COLUMNS contains duplicates: ${constDupes.join(", ")}`);
}
if (sqlDupes.length) {
  fail(`inline SQL column list contains duplicates: ${sqlDupes.join(", ")}`);
}

const constSet = new Set(constColumns);
const sqlSet = new Set(sqlColumns);
const onlyInConst = constColumns.filter((entry) => !sqlSet.has(entry)).sort();
const onlyInSql = sqlColumns.filter((entry) => !constSet.has(entry)).sort();
if (onlyInConst.length || onlyInSql.length) {
  if (onlyInConst.length) {
    fail(
      `columns in REQUIRED_COLUMNS but missing from inline SQL list: ${onlyInConst.join(", ")}`,
    );
  }
  fail(
    `columns in inline SQL list but missing from REQUIRED_COLUMNS: ${onlyInSql.join(", ")}`,
  );
}

// --- Every required table must have a CREATE TABLE in some migration ---
const tablesBlock = /const REQUIRED_TABLES = \[([\s\S]*?)\] as const;/.exec(
  guardText,
)?.[1];
if (tablesBlock === undefined) {
  fail(`could not parse REQUIRED_TABLES in ${guardRel}`);
}
const requiredTables = parseStringList(tablesBlock, "REQUIRED_TABLES");
if (requiredTables.length === 0) {
  fail(`REQUIRED_TABLES parsed as empty in ${guardRel}`);
}
const tableDupes = duplicates(requiredTables);
if (tableDupes.length) {
  fail(`REQUIRED_TABLES contains duplicates: ${tableDupes.join(", ")}`);
}

const migrationNames = readdirSync(migrationsDir)
  .filter((name) => name.endsWith(".sql"))
  .sort();
if (migrationNames.length === 0) {
  fail(`no .sql migration files found in ${relative(root, migrationsDir)}`);
}
const migrationSql = migrationNames
  .map((name) =>
    readFileSync(join(migrationsDir, name), "utf8").replace(/^\uFEFF/, ""),
  )
  .join("\n");

const missingCreates = requiredTables.filter((table) => {
  const escaped = table.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const createRe = new RegExp(
    `CREATE TABLE(?:\\s+IF NOT EXISTS)?\\s+(?:public\\.)?"?${escaped}"?\\s*\\(`,
    "i",
  );
  return !createRe.test(migrationSql);
});
if (missingCreates.length) {
  fail(
    `required tables with no CREATE TABLE in migrations/*.sql: ${missingCreates.join(", ")}`,
  );
}

console.log(
  `Schema-guard check passed: REQUIRED_COLUMNS (${constColumns.length}) matches inline SQL list (${sqlColumns.length}); all ${requiredTables.length} required tables have a CREATE TABLE across ${migrationNames.length} migration file(s).`,
);
