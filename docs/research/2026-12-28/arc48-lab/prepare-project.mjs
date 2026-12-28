import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";

const [fixtureArg, tgzArg, targetArg, issueArg = "03"] = process.argv.slice(2);
if (!fixtureArg || !tgzArg || !targetArg) {
  console.error("usage: node prepare-project.mjs <fixture-dir> <arc-loop.tgz> <target-dir> [issue]");
  process.exit(2);
}
const fixture = resolve(fixtureArg), tgz = resolve(tgzArg), target = resolve(targetArg), issue = issueArg;
if (existsSync(target)) throw new Error("target already exists: " + target);
mkdirSync(target, { recursive: true });
cpSync(fixture, target, { recursive: true });
function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: target, encoding: "utf8", timeout: 180000, maxBuffer: 32 * 1024 * 1024, ...options });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed (${result.status})\n${result.stdout}\n${result.stderr}`);
  }
  return result.stdout;
}
run("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--save-dev", tgz]);
const bin = join(target, "node_modules", ".bin", "arc-loop");
run(bin, ["skills", "add", "--no-global"]);
run(bin, ["tools", "add", "@arc-loop/harness-improvement"]);
// Prepare the requested issue file when a caller supplies a later issue template.
if (issue !== "03") {
  const source = join(target, "content", "variants-issue-03.json");
  const replacement = process.env.ARC48_VARIANTS_TEMPLATE;
  if (!replacement) throw new Error("ARC48_VARIANTS_TEMPLATE is required for issue " + issue);
  cpSync(replacement, join(target, "content", `variants-issue-${issue}.json`));
  // Keep issue-03 historical content? The next comparable task uses a fresh issue copy.
  const { rmSync } = await import("node:fs");
  rmSync(source);
}
console.log(JSON.stringify({ target, issue, bin, tools: run(bin, ["tools", "list", "--json"]) }, null, 2));
