#!/usr/bin/env node
// Neutralize invented templated copy in src/data/jobs.ts (Cycle1-F8).
// Sources: AUDIT/2026-12-12/CYCLE1_V10_CONTENT.md §2.3 + F10-F13;
// AUDIT/2026-12-12/05_JOBS_CATALOGUE_AUDIT.md §3 (template groups).
// Scope (conservative, idempotent):
//  - Benefits: only exact V10-flagged strings, and entitlement removals
//    only in roles sharing a templated benefits block (>=2 identical).
//    Flagged compensation adjectives are replaced with the factual
//    "Compensation as stated in this listing" (compensation fields are
//    NEVER edited here; pay bands stay owner-verify). Remote/flexible
//    variants in templated blocks become the factual pair
//    "Remote-first role" + "Flexible scheduling within agreed core
//    hours", only when workArrangement is "Remote".
//  - Tools: only the explicit per-slug removals in TOOL_REMOVALS below
//    (Git/Figma entries the audits identify as mismatched for those
//    roles). No tools are invented; generic entries are kept.
//  - F13: the two exact real-estate superlative strings for
//    real-estate-operations-associate (workingHours confirms US-aligned).
// Usage: node scripts/neutralize-templated-jobs.mjs [--dry-run]
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const dryRun = process.argv.includes("--dry-run");
const scriptDir = dirname(fileURLToPath(import.meta.url));
const target = resolve(join(scriptDir, "../src/data/jobs.ts"));

const STATED = "Compensation as stated in this listing";
const REMOTE_PAIR = ["Remote-first role", "Flexible scheduling within agreed core hours"];
// V10 §2.3/F10-F11 entitlement inventions: removed in templated blocks only.
const REMOVE_TEMPLATED = new Set([
  "Budget for learning and conferences",
  "Clear equity-style growth paths",
  "Direct client and leadership exposure",
  "Dedicated People Partner for day-to-day support",
  "Structured onboarding and ongoing training",
]);
// Remote/flexible variants in templated blocks -> REMOTE_PAIR (Remote roles only).
const REMOTE_VARIANTS = new Set([
  "Remote-first with flexible hours",
  "Remote-friendly, flexible working schedule",
]);
const COMP_ADJECTIVE_REPLACEMENTS = new Map([
  ["Highly competitive compensation", STATED],
  ["Competitive monthly compensation", STATED],
  // Bespoke variant of the V10 senior string (5 roles); same de-hyping swap.
  ["Highly competitive monthly compensation", STATED],
]);
// V10 F13, real-estate-operations-associate only (benefits jobs.ts:5287/5289;
// workingHours jobs.ts:5293 "primarily US Eastern, Pacific, or Mountain").
const F13_SLUGS = new Map([
  [
    "real-estate-operations-associate",
    new Map([
      [
        "Fully remote role working with leading real estate professionals",
        "Fully remote role supporting real estate clients",
      ],
      [
        "Exposure to US, UK, and Australian property markets",
        "Aligned to client time zones (mainly US)",
      ],
    ]),
  ],
]);
// Explicit tool removals only. Senior template (05 audit §3, n=18): "Git" is
// a dev version-control tool, clearly mismatched for these non-engineering
// roles (V10 names actuary/Git explicitly); kept for engineering-adjacent
// templated roles (cto, cloud, engineering directors, ml/pen-tester/staff/
// senior-fullstack/solutions, quant, product-manager). Mid template (n=15):
// "Figma" mismatched for non-design roles (V10 names back-end/Figma; 05
// audit names Figma list applied to back-end + business-analyst alike);
// "Git" mismatched for non-engineering roles. Generic entries (Notion,
// Jira, Analytics/Communication/Project suites, Cloud platforms) are kept.
const TOOL_REMOVALS = new Map([
  ["actuary", ["Git"]],
  ["ceo-fractional", ["Git"]],
  ["clinical-research-associate", ["Git"]],
  ["corporate-counsel", ["Git"]],
  ["director-of-remote-operations", ["Git"]],
  ["head-of-growth", ["Git"]],
  ["telehealth-physician", ["Git"]],
  ["teleradiologist", ["Git"]],
  ["back-end-developer", ["Figma"]],
  ["business-analyst", ["Figma", "Git"]],
  ["financial-analyst", ["Figma", "Git"]],
  ["grant-writer", ["Figma", "Git"]],
  ["medical-coding-specialist", ["Figma", "Git"]],
  ["operations-analyst", ["Figma", "Git"]],
  ["salesforce-administrator", ["Figma"]],
  ["systems-administrator", ["Figma"]],
  ["paid-ads-ppc-specialist", ["Git"]],
  ["scrum-master-agile-coach", ["Git"]],
  ["seo-director-manager", ["Git"]],
]);

const raw = readFileSync(target, "utf8");
const hadBom = raw.charCodeAt(0) === 0xfeff;
const text = hadBom ? raw.slice(1) : raw;
const eol = text.includes("\r\n") ? "\r\n" : "\n";
const lines = text.split(/\r?\n/);

function stringLiterals(line) {
  return [...line.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) =>
    m[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\"),
  );
}
function findArray(block, field) {
  for (let i = block.start; i <= block.end; i++) {
    const m = lines[i].match(new RegExp(`^    ${field}: \\[(.*)$`));
    if (!m) continue;
    if (m[1].includes("]")) return { start: i, end: i, values: stringLiterals(lines[i]) };
    const values = [];
    for (let j = i + 1; j <= block.end; j++) {
      if (/^    \],?\s*$/.test(lines[j])) return { start: i, end: j, values };
      values.push(...stringLiterals(lines[j]));
    }
    return { start: i, end: j, values };
  }
  return null;
}
function findScalar(block, field) {
  for (let i = block.start; i <= block.end; i++) {
    const m = lines[i].match(new RegExp(`^    ${field}: "([^"]*)"`));
    if (m) return m[1];
  }
  return null;
}
function formatArray(field, values) {
  if (values.length === 0) return [`    ${field}: [],`];
  return [
    `    ${field}: [`,
    ...values.map((v) => `      ${JSON.stringify(v)},`),
    "    ],",
  ];
}

// Parse job blocks: "  {" ... "    slug: ..." ... "  }," under JOBS.
const blocks = [];
for (let i = 0; i < lines.length; i++) {
  if (!/^  \{\s*$/.test(lines[i])) continue;
  const slugLine = lines[i + 1] ?? "";
  const sm = slugLine.match(/^    slug: "([^"]+)"/);
  if (!sm) continue;
  let end = -1;
  for (let j = i + 1; j < lines.length; j++) {
    if (/^  \},?\s*$/.test(lines[j])) {
      end = j;
      break;
    }
  }
  if (end === -1) continue;
  blocks.push({ slug: sm[1], start: i, end });
}
if (blocks.length === 0) throw new Error("No job blocks parsed; refusing to edit.");

// Compensation snapshot (must never change).
const compBefore = lines.filter((l) => /^    compensation:/.test(l)).map((l) => l.trim());

const roles = blocks.map((block) => ({
  ...block,
  workArrangement: findScalar(block, "workArrangement"),
  benefits: findArray(block, "benefits"),
  tools: findArray(block, "softwareTools"),
}));

// Templated = benefits array identical in >= 2 roles (05 audit: 18 + 34).
const benefitGroups = new Map();
for (const r of roles) {
  if (!r.benefits) continue;
  const key = JSON.stringify(r.benefits.values);
  benefitGroups.set(key, [...(benefitGroups.get(key) ?? []), r.slug]);
}
const templatedSlugs = new Set(
  [...benefitGroups.values()].filter((g) => g.length >= 2).flat(),
);

const stats = {
  benefitsRemoved: new Map(),
  benefitsReplaced: new Map(),
  remoteVariantsExpanded: 0,
  remoteVariantsKeptNonRemote: 0,
  f13Replaced: new Map(),
  deduped: 0,
  toolRemovals: [],
  rolesChanged: new Set(),
  arraysChanged: 0,
};
const bump = (map, k) => map.set(k, (map.get(k) ?? 0) + 1);

function neutralizeBenefits(role) {
  const templated = templatedSlugs.has(role.slug);
  const out = [];
  for (const item of role.benefits.values) {
    if (templated && REMOVE_TEMPLATED.has(item)) {
      bump(stats.benefitsRemoved, item);
      continue;
    }
    if (COMP_ADJECTIVE_REPLACEMENTS.has(item)) {
      bump(stats.benefitsReplaced, item);
      out.push(COMP_ADJECTIVE_REPLACEMENTS.get(item));
      continue;
    }
    const f13 = F13_SLUGS.get(role.slug);
    if (f13?.has(item)) {
      bump(stats.f13Replaced, item);
      out.push(f13.get(item));
      continue;
    }
    if (templated && REMOTE_VARIANTS.has(item)) {
      if (role.workArrangement === "Remote") {
        stats.remoteVariantsExpanded++;
        out.push(...REMOTE_PAIR);
      } else {
        stats.remoteVariantsKeptNonRemote++;
        out.push(item);
      }
      continue;
    }
    out.push(item);
  }
  const deduped = [...new Set(out)];
  stats.deduped += out.length - deduped.length;
  return deduped;
}

const edits = [];
for (const role of roles) {
  if (role.benefits) {
    const next = neutralizeBenefits(role);
    if (JSON.stringify(next) !== JSON.stringify(role.benefits.values)) {
      stats.rolesChanged.add(role.slug);
      stats.arraysChanged++;
      edits.push({ start: role.benefits.start, end: role.benefits.end, lines: formatArray("benefits", next) });
    }
  }
  if (role.tools && TOOL_REMOVALS.has(role.slug)) {
    const remove = new Set(TOOL_REMOVALS.get(role.slug));
    const removedHere = role.tools.values.filter((v) => remove.has(v));
    const next = role.tools.values.filter((v) => !remove.has(v));
    if (removedHere.length > 0) {
      for (const v of removedHere) stats.toolRemovals.push(`${role.slug}: removed ${JSON.stringify(v)}`);
      stats.rolesChanged.add(role.slug);
      stats.arraysChanged++;
      edits.push({ start: role.tools.start, end: role.tools.end, lines: formatArray("softwareTools", next) });
    }
  }
}

edits.sort((a, b) => b.start - a.start);
const outLines = [...lines];
for (const e of edits) outLines.splice(e.start, e.end - e.start + 1, ...e.lines);
const outText = outLines.join(eol);

// Hard assertion: compensation lines byte-identical before/after.
const compAfter = outText.split(/\r?\n/).filter((l) => /^    compensation:/.test(l)).map((l) => l.trim());
if (JSON.stringify(compBefore) !== JSON.stringify(compAfter)) {
  throw new Error("Compensation lines changed; refusing to write.");
}
const distinctComp = new Set(compBefore.map((l) => l.replace(/^compensation:\s*/, ""))).size;

console.log(`${dryRun ? "DRY-RUN (no write)" : "APPLY"} ${target}${hadBom ? " (stripped BOM)" : ""}`);
console.log(`roles scanned: ${roles.length}; templated (shared benefits): ${templatedSlugs.size}; bespoke: ${roles.length - templatedSlugs.size}`);
console.log(`benefits arrays changed: ${edits.filter((e) => e.lines[0].includes("benefits:")).length}; roles changed: ${stats.rolesChanged.size}; total arrays changed: ${stats.arraysChanged}`);
for (const [k, v] of [...stats.benefitsRemoved].sort()) console.log(`  removed benefit x${v}: ${JSON.stringify(k)}`);
for (const [k, v] of [...stats.benefitsReplaced].sort()) console.log(`  replaced benefit x${v}: ${JSON.stringify(k)} -> ${JSON.stringify(STATED)}`);
console.log(`  remote variants expanded (Remote roles): ${stats.remoteVariantsExpanded}; kept (non-Remote): ${stats.remoteVariantsKeptNonRemote}; duplicate items deduped: ${stats.deduped}`);
for (const [k, v] of [...stats.f13Replaced].sort()) console.log(`  F13 replaced x${v}: ${JSON.stringify(k)}`);
console.log(`softwareTools entries removed: ${stats.toolRemovals.length}`);
for (const t of stats.toolRemovals) console.log(`  ${t}`);
console.log(`compensation lines: ${compBefore.length} (${distinctComp} distinct; owner-verify, unchanged: PASS)`);

if (!dryRun) {
  writeFileSync(target, outText, "utf8");
  console.log(`wrote ${target}`);
}
