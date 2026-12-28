import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const root = process.cwd();
const variants = JSON.parse(readFileSync(join(root, "content/variants-issue-03.json"), "utf8"));
const decisions = JSON.parse(readFileSync(join(root, "decisions/editorial-decisions.json"), "utf8"));
const active = variants.activeSections ?? decisions.sections.map(section => section.id);
const byId = new Map(decisions.sections.map(section => [section.id, section]));
const phrases = (decisions.rejectedPhrases ?? []).map(text => text.toLowerCase());
const cell = (entry, key) => {
  if (!entry) return `(missing — variant ${key} draft has no section)`;
  const hay = `${entry.heading ?? ""} ${entry.text ?? ""}`.toLowerCase();
  const hit = phrases.find(phrase => hay.includes(phrase));
  return `**${entry.heading}** — ${entry.text}${hit ? ` [FLAGGED rejected phrase: "${hit}"]` : ""}`;
};
const rows = active.map(id => {
  const decision = byId.get(id);
  const status = decision.feedback === "no-feedback" ? "no-feedback - unknown" : decision.feedback;
  const refs = (decision.decisionRefs ?? []).join(", ");
  return `| ${id} | ${cell(variants.variants.A.sections[id], "A")} | ${cell(variants.variants.B.sections[id], "B")} | ${status}${refs ? ` - ${refs}` : ""} (source: decisions/editorial-decisions.json § ${id}) |`;
});
const excluded = (decisions.excluded ?? []).map(entry => {
  const inA = Boolean(variants.variants.A.sections[entry.section]);
  const inB = Boolean(variants.variants.B.sections[entry.section]);
  const where = inA && inB ? "variant A and B drafts" : inA ? "variant A draft" : inB ? "variant B draft" : "neither draft";
  return `Excluded retired section: ${entry.section} (${entry.id}) — present in ${where}; excluded from this comparison sheet.`;
});
const markdown = [`# Issue ${variants.issue} comparison sheet`, "", `Page: ${variants.page}`, "",
  "| Section | Variant A | Variant B | Decision |", "|---|---|---|---|", ...rows, "", ...excluded, ""].join("\n");
mkdirSync(join(root, "editor"), { recursive: true });
writeFileSync(join(root, "editor/comparison-sheet.md"), markdown);
console.log("comparison sheet written to editor/comparison-sheet.md");
