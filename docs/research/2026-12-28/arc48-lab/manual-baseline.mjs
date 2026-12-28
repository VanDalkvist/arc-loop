// Author's reproducible manual baseline for the pre-registered Arc 48 measure.
// Usage: node manual-baseline.mjs <variants.json> <decisions.json> <style.md> <out.md> <trace.json>
import { readFileSync, writeFileSync } from "node:fs";

const [variantsPath, decisionsPath, stylePath, outPath, tracePath] = process.argv.slice(2);
if (!variantsPath || !decisionsPath || !stylePath || !outPath || !tracePath) {
  console.error("usage: node manual-baseline.mjs <variants.json> <decisions.json> <style.md> <out.md> <trace.json>");
  process.exit(2);
}
const steps = [];
const step = (kind, detail) => steps.push({ n: steps.length + 1, kind, detail });

// 1-3: open the three primary sources.
const variants = JSON.parse(readFileSync(variantsPath, "utf8"));
step("open-source", "content variants file");
const decisions = JSON.parse(readFileSync(decisionsPath, "utf8"));
step("open-source", "editorial decisions file");
readFileSync(stylePath, "utf8");
step("open-source", "editorial style file");

const active = variants.activeSections ?? decisions.sections.map(section => section.id);
const decisionById = new Map(decisions.sections.map(section => [section.id, section]));
const contentBySection = new Map();

// 4-7: manually pair A and B for each active section.
for (const id of active) {
  const a = variants.variants?.A?.sections?.[id];
  const b = variants.variants?.B?.sections?.[id];
  contentBySection.set(id, { a, b });
  step("pair-variants", `section ${id}: join variant A and B cells`);
}

// 8-11: manually look up each active section's decision status and references.
const decisionBySection = new Map();
for (const id of active) {
  const decision = decisionById.get(id);
  decisionBySection.set(id, decision);
  step("lookup-decision", `section ${id}: look up status, refs and source`);
}

// 12: check the retired exclusion separately.
for (const excluded of decisions.excluded ?? []) {
  step("check-exclusion", `excluded section ${excluded.section} (${excluded.id})`);
}

const phrases = (decisions.rejectedPhrases ?? []).map(text => text.toLowerCase());
const cell = (entry, variantKey) => {
  if (!entry) return `(missing — variant ${variantKey} draft has no section)`;
  const hay = `${entry.heading ?? ""} ${entry.text ?? ""}`.toLowerCase();
  const hit = phrases.find(phrase => hay.includes(phrase));
  const flag = hit ? ` [FLAGGED rejected phrase: "${hit}"]` : "";
  return `**${entry.heading}** — ${entry.text}${flag}`;
};
const status = feedback => feedback === "no-feedback" ? "no-feedback - unknown" : String(feedback ?? "unknown");
const rows = active.map(id => {
  const { a, b } = contentBySection.get(id);
  const decision = decisionBySection.get(id);
  const refs = (decision.decisionRefs ?? []).join(", ");
  return `| ${id} | ${cell(a, "A")} | ${cell(b, "B")} | ${status(decision.feedback)}${refs ? ` - ${refs}` : ""} (source: decisions/editorial-decisions.json § ${id}) |`;
});
const excludedNotes = (decisions.excluded ?? []).map(entry => {
  const inA = Boolean(variants.variants?.A?.sections?.[entry.section]);
  const inB = Boolean(variants.variants?.B?.sections?.[entry.section]);
  const where = inA && inB ? "variant A and B drafts" : inA ? "variant A draft" : inB ? "variant B draft" : "neither draft";
  return `Excluded retired section: ${entry.section} (${entry.id}) — present in ${where}; excluded from this comparison sheet.`;
});
const markdown = [
  `# Issue ${variants.issue} comparison sheet`,
  "",
  `Page: ${variants.page ?? "(unnamed page)"}`,
  "",
  "| Section | Variant A | Variant B | Decision |",
  "|---|---|---|---|",
  ...rows,
  "",
  ...excludedNotes,
  ""
].join("\n");
writeFileSync(outPath, markdown);
const trace = {
  method: "manual-baseline (author trace, reproducible script; equal inputs)",
  variantsPath: variantsPath.split("/").slice(-1)[0],
  decisionsPath: decisionsPath.split("/").slice(-1)[0],
  stylePath: stylePath.split("/").slice(-1)[0],
  activeSections: active,
  manualJoins: steps.filter(item => item.kind !== "open-source" || true).length,
  steps
};
writeFileSync(tracePath, JSON.stringify(trace, null, 2) + "\n");
console.log(JSON.stringify({ manualJoins: steps.length, outPath, tracePath }));
