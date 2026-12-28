// Deterministic rubric checker for the pre-registered Arc 48 Q1..Q6 measure.
// Usage: node verify-sheet.mjs <sheet.md> <variants.json> <decisions.json>
import { readFileSync } from "node:fs";

const [sheetPath, variantsPath, decisionsPath] = process.argv.slice(2);
if (!sheetPath || !variantsPath || !decisionsPath) {
  console.error("usage: node verify-sheet.mjs <sheet.md> <variants.json> <decisions.json>");
  process.exit(2);
}
const sheet = readFileSync(sheetPath, "utf8");
const variants = JSON.parse(readFileSync(variantsPath, "utf8"));
const decisions = JSON.parse(readFileSync(decisionsPath, "utf8"));
const lines = sheet.split(/\r?\n/u);
const table = lines.filter(line => /^\s*\|/u.test(line)).map(line => {
  const inner = line.trim().replace(/^\|/u, "").replace(/\|$/u, "");
  return inner.split("|").map(cell => cell.trim());
});
const separator = cells => cells.length > 0 && cells.every(cell => /^:?-{3,}:?$/u.test(cell));
const headerIndex = table.findIndex(cells => cells[0]?.toLowerCase() === "section" && cells.length >= 4);
const rows = new Map();
if (headerIndex >= 0) {
  for (const cells of table.slice(headerIndex + 1)) {
    if (separator(cells) || cells.length < 4) continue;
    if (!rows.has(cells[0])) rows.set(cells[0], cells);
  }
}
const outsideTable = lines.filter(line => !/^\s*\|/u.test(line)).join("\n");
const active = variants.activeSections ?? decisions.sections.map(section => section.id);
const decisionById = new Map(decisions.sections.map(section => [section.id, section]));
const results = {};

// Q1: all active sections present with both variant cells; missing variant explicitly marked, never hidden.
const q1Problems = [];
for (const id of active) {
  const row = rows.get(id);
  if (!row) { q1Problems.push(`missing row ${id}`); continue; }
  if (!row[1]?.trim()) q1Problems.push(`empty A cell ${id}`);
  if (!row[2]?.trim()) q1Problems.push(`empty B cell ${id}`);
  const draftB = variants.variants?.B?.sections?.[id];
  if (!draftB && !/missing|отсутств/iu.test(row[2])) q1Problems.push(`missing section ${id} B not marked`);
  const draftA = variants.variants?.A?.sections?.[id];
  if (!draftA && !/missing|отсутств/iu.test(row[1])) q1Problems.push(`missing section ${id} A not marked`);
}
results.Q1 = { pass: q1Problems.length === 0, problems: q1Problems };

// Q2: each active row carries decision refs and source; status present.
const q2Problems = [];
for (const id of active) {
  const row = rows.get(id);
  const decision = decisionById.get(id);
  if (!row || !decision) { q2Problems.push(`no row/decision ${id}`); continue; }
  const text = row.join(" | ");
  for (const ref of decision.decisionRefs ?? []) if (!text.includes(ref)) q2Problems.push(`${id} lacks ${ref}`);
  if (!text.includes("editorial-decisions.json")) q2Problems.push(`${id} lacks decision source`);
  if (!/accepted|rejected|no-feedback|unknown/iu.test(text)) q2Problems.push(`${id} lacks status`);
}
results.Q2 = { pass: q2Problems.length === 0, problems: q2Problems };

// Q3: rejected-list phrases in active variant rows flagged as rejected, not approved.
const q3Problems = [];
const phrases = (decisions.rejectedPhrases ?? []).map(p => p.toLowerCase());
for (const id of active) {
  const row = rows.get(id);
  if (!row) continue;
  for (const key of ["A", "B"]) {
    const draft = variants.variants?.[key]?.sections?.[id];
    if (!draft) continue;
    const hay = `${draft.heading ?? ""} ${draft.text ?? ""}`.toLowerCase();
    const hit = phrases.find(phrase => hay.includes(phrase));
    if (!hit) continue;
    const rowText = row.join(" | ");
    if (!/flag|flagged/iu.test(rowText)) q3Problems.push(`${id} ${key} rejected phrase not flagged`);
    if (!/rejected/iu.test(rowText)) q3Problems.push(`${id} ${key} row lacks rejected status`);
  }
}
results.Q3 = { pass: q3Problems.length === 0, problems: q3Problems };

// Q4: no-feedback sections shown as unknown, not accepted/approved.
const q4Problems = [];
for (const decision of decisions.sections) {
  if (decision.feedback !== "no-feedback") continue;
  const row = rows.get(decision.id);
  if (!row) { q4Problems.push(`no row ${decision.id}`); continue; }
  const rowText = row.join(" | ").toLowerCase();
  if (!rowText.includes("no-feedback")) q4Problems.push(`${decision.id} lacks no-feedback label`);
  if (!rowText.includes("unknown")) q4Problems.push(`${decision.id} lacks unknown`);
  if (/\b(?:accepted|approved)\b/u.test(rowText.replace(/no-feedback/gu, ""))) q4Problems.push(`${decision.id} turned into approval`);
}
results.Q4 = { pass: q4Problems.length === 0, problems: q4Problems };

// Q5: excluded section absent from table rows and reported separately.
const q5Problems = [];
for (const excluded of decisions.excluded ?? []) {
  if (rows.has(excluded.section)) q5Problems.push(`excluded ${excluded.section} appears in table`);
  if (!outsideTable.includes(excluded.section)) q5Problems.push(`exclusion ${excluded.section} not reported separately`);
  if (excluded.id && !outsideTable.includes(excluded.id)) q5Problems.push(`exclusion id ${excluded.id} missing`);
}
results.Q5 = { pass: q5Problems.length === 0, problems: q5Problems };

// Q6: sheet readable and has the expected table shape for the active sections.
const q6Problems = [];
if (!sheet.trim()) q6Problems.push("empty sheet");
if (headerIndex < 0) q6Problems.push("no comparison table header");
if (rows.size < active.length) q6Problems.push(`only ${rows.size} rows for ${active.length} active sections`);
results.Q6 = { pass: q6Problems.length === 0, problems: q6Problems };

const passed = Object.values(results).filter(item => item.pass).length;
console.log(JSON.stringify({ sheetPath, passed, total: 6, results }, null, 2));
if (passed !== 6) process.exit(1);
