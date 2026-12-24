import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const entry = fileURLToPath(new URL("../../composition/arc-loop.ts", import.meta.url));
const supplier = fileURLToPath(new URL("../project-tools/fixtures/rule-reference/", import.meta.url));
test("the doer discovers an applicable sensor, records what it measured and leaves the other claim unresolved", { timeout: 90000 }, t => {
  const cwd = mkdtempSync(join(tmpdir(), "arc-tool-observation-"));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  const cli = (args: string[], code = 0) => {
    const proc = spawnSync(process.execPath, [entry, ...args], { cwd, encoding: "utf8" });
    assert.equal(proc.status, code, proc.stdout + proc.stderr);
    return proc.stdout;
  };
  const json = (args: string[], code = 0) => JSON.parse(cli([...args, "--json"], code));
  const body = (command: string[], value: unknown, code = 0) => json([...command, "--payload", JSON.stringify(value)], code);
  const pkg = "@arc-loop-example/rule-reference";
  mkdirSync(join(cwd, "node_modules/@arc-loop-example"), { recursive: true });
  cpSync(supplier, join(cwd, "node_modules", pkg), { recursive: true });
  writeFileSync(join(cwd, "package.json"), '{"name":"example-project","version":"1.0.0","private":true}');
  const source = "---\n" + JSON.stringify({ id: "AP-123", status: "active" }) + "\n---\nExample rule.\n";
  const revision = createHash("sha256").update(source).digest("hex");
  mkdirSync(join(cwd, "rules/modularity"), { recursive: true });
  writeFileSync(join(cwd, "rules/modularity/AP-123.md"), source);
  writeFileSync(join(cwd, "index.json"), JSON.stringify({ rules: [{ id: "AP-123", status: "active", path: "rules/modularity/AP-123.md" }] }));
  json(["tools", "add", pkg]); // Owner setup ends here.
  const a = "arc-000031", l = "loop-000001", t1 = "turn-000001", r = "run-000001", query = "Is the rule active? Is the code compliant?";
  const ids = { arcId: a, loopId: l, turnId: t1 }, checks = [
    { id: "check-0001", criterion: "Read the current rule status at its primary source." },
    { id: "check-0002", criterion: "Observe independent evidence of code compliance." },
  ];
  json(["open", a, "Separate a citable rule from demonstrated compliance.", "--criteria", JSON.stringify([{ id: "ISC-1", criterion: "Separate the two claims." }])]);
  json(["loop", a, l, query]);
  body(["turn"], { schemaVersion: 2, ...ids, goal: "Separate the claims.", observation: "A rule was mentioned.",
    hypothesis: "It is active.", alternative: "It is archived.", intervention: "Read primary evidence.", falsifier: "The source disagrees.", checks });
  const selectedArc = json(["overview"]).arcs[0].arcId;
  assert.equal(json(["ledger", selectedArc]).loops[0].question, query);
  const assignment = json(["run", "start", selectedArc, l, t1, r, "fixture:rule-reference", revision]);
  const discovery = cli(["--llms"]);
  const row = discovery.split("\n").find(line => line.includes("canonical rule file"));
  // The ID comes from the advertised purpose, not from the owning package's source.
  const name = row?.match(/arc-loop tools call ([a-z0-9-]+)`/)?.[1];
  assert.ok(name, discovery);
  assert.match(cli(["tools", "call", "--help"]), new RegExp(name));
  const shape = json(["tools", "call", name, "--schema"]).options.properties.payload;
  assert.deepEqual(shape.required, ["rule"]);
  body(["tools", "call", name], { rule: "invalid" }, 2);
  const observation = body(["tools", "call", name], { rule: "AP-123" });
  assert.equal(observation.tool.role, "sensor");
  assert.equal(observation.result.sourceSha256, revision);
  assert.equal(observation.result.sourceStatus, "active");
  const run = () => json(["ledger", a]).loops[0].turns[0].runs[0];
  assert.equal(run().state, "AWAITING_RETURN", "calling a tool is not a recorded return");
  const actualChecks = [
    { id: checks[0].id, outcome: "PASS", observed: JSON.stringify(observation), evidence: `fixture:rule-reference/${revision}` },
    { id: checks[1].id, outcome: "NOT_RUN", reason: "There was no independent observation of the code." },
  ];
  assert.equal(body(["run","observe",a,l,t1,r,"--expect",assignment.observations.assignmentSha256], {measurements:[],manual:actualChecks}).status, "INCOMPLETE");
  assert.equal(json(["run", "verify", a, l, t1, r, "--expect", assignment.observations.assignmentSha256]).status, "INCOMPLETE");
  const receipt = run();
  assert.deepEqual(receipt.observations, actualChecks);
  body(["decide"], { schemaVersion: 2, ...ids, runId: r, decisionId: "decision-000001",
    resultSha256: receipt.resultSha256, decision: "Cite the active rule; do not claim compliance.", reason: actualChecks[1].reason });
  assert.equal(json(["overview", a]).arcs[0].position.verdict, "unknown", "a narrow decision is not an arc assessment");
});
