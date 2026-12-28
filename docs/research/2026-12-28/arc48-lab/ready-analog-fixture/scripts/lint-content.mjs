import { readFileSync } from "node:fs";
const variants = JSON.parse(readFileSync(new URL("../content/variants-issue-03.json", import.meta.url), "utf8"));
const decisions = JSON.parse(readFileSync(new URL("../decisions/editorial-decisions.json", import.meta.url), "utf8"));
if (!variants.variants?.A || !variants.variants?.B) throw new Error("two variants required");
if (!Array.isArray(decisions.sections) || !Array.isArray(decisions.accepted)) throw new Error("editorial decisions missing");
console.log(`content structure ok: issue ${variants.issue}, ${variants.activeSections.length} active sections`);
