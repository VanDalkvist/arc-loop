import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { readRoadmap, renderRoadmap } from "../modules/roadmap/index.ts";

const project = fileURLToPath(new URL("../../", import.meta.url));
const file = join(project, "ROADMAP.md");
const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== "--check"))
  throw new Error("Usage: npm run roadmap -- [--check]");
const markdown = renderRoadmap(readRoadmap(project));
if (args[0] === "--check") {
  if (readFileSync(file, "utf8") !== markdown) throw new Error("ROADMAP.md is stale; run npm run roadmap");
  console.log("ROADMAP.md is current.");
} else {
  writeFileSync(file, markdown);
  console.log("ROADMAP.md updated.");
}
