import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const entryUrl = new URL("../../composition/arc-loop.ts", import.meta.url);
const entry = fileURLToPath(entryUrl);
const proposal = JSON.parse(readFileSync(new URL("./fixtures/delivery/turn-000001/proposal.json", import.meta.url), "utf8"));
const ARC = proposal.arcId, LOOP = proposal.loopId, TURN = proposal.turnId;

test("domain outcomes are shell exit policy, not MCP server exit status", { timeout: 30000 }, async (t) => {
  const project = mkdtempSync(join(tmpdir(), "arc-transport-"));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  function shell(args: string[], code = 0) {
    const result = spawnSync(process.execPath, [entry, ...args, "--json"], { cwd: project, encoding: "utf8" });
    assert.equal(result.status, code, result.stdout + result.stderr);
    return JSON.parse(result.stdout);
  }
  shell(["open", ARC, "Fixture outcome", "--criteria", JSON.stringify([{ id: "ISC-1", criterion: "The fixture reader can access the delivered report." }])]);
  shell(["loop", ARC, LOOP, "Can the independent checks distinguish outcomes?"]);
  shell(["turn", "--payload", JSON.stringify(proposal)]);
  const start = (run: string) => shell(["run", "start", ARC, LOOP, TURN, run, "fixture", "transport-v1"]).observations;
  const first = { id: "check-0001", outcome: "PASS", observed: "Fixture acknowledgement", evidence: "fixture:ack" };
  const runs = [
    { id: "run-000001", result: "FAILED", check: { id: "check-0002", outcome: "FAIL", observed: "Fixture absence", evidence: "fixture:absent" } },
    { id: "run-000002", result: "INCOMPLETE", check: { id: "check-0002", outcome: "NOT_RUN", reason: "Synthetic case intentionally unobserved" } },
    { id: "run-000003", result: "SATISFIED", check: { id: "check-0002", outcome: "PASS", observed: "Fixture presence", evidence: "fixture:present" } },
  ].map(run => ({ ...run, payload: { ...start(run.id), checks: [first, run.check] } }));

  const child = spawn(process.execPath, [entry, "--mcp"], { cwd: project, stdio: ["pipe", "pipe", "pipe"] });
  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", chunk => { stderr += chunk; });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const exited = once(child, "exit");
  t.after(() => { child.stdin.destroy(); if (child.exitCode === null) child.kill(); });
  let id = 0;
  async function rpc(method: string, params: unknown) {
    const requestId = ++id;
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: requestId, method, params }) + "\n");
    for (;;) {
      const line = await lines.next();
      assert.equal(line.done, false, "MCP closed before reply: " + stderr);
      const reply = JSON.parse(line.value!);
      if (reply.id === requestId) return reply;
    }
  }
  const init = await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "transport-fixture", version: "1" } });
  assert.ok(init.result, JSON.stringify(init));
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  const tool = async (name: string, args: unknown) => rpc("tools/call", { name, arguments: args });
  // Invalid requests stay protocol errors; valid negative outcomes are ordinary data.
  const invalid = await tool("run_record", { payload: {} });
  assert.ok(invalid.error || invalid.result?.isError, "invalid observations must fail validation");
  for (const run of runs) {
    const reply = await tool("run_record", { payload: run.payload });
    assert.equal(reply.result.isError ?? false, false, JSON.stringify(reply));
    assert.equal(JSON.parse(reply.result.content[0].text).status, run.result);
    assert.equal(child.exitCode, null, "valid domain result must not close server");
  }
  const failureVerification = await tool("run_verify", { arc: ARC, loop: LOOP, turn: TURN, run: runs[0].id });
  assert.equal(failureVerification.result.isError ?? false, false);
  assert.equal(JSON.parse(failureVerification.result.content[0].text).status, "FAILED");
  const discovery = await rpc("tools/list", {});
  assert.ok(discovery.result.tools.some((x: { name: string }) => x.name === "run_record"));
  child.stdin.end();
  assert.deepEqual(await exited, [0, null], stderr);

  // One-shot shell calls through a pipe keep their distinct exit-code contract.
  for (const run of runs) {
    const result = shell(["run", "verify", ARC, LOOP, TURN, run.id], run.result === "SATISFIED" ? 0 : 1);
    assert.equal(result.status, run.result);
  }
  // Embedded CLI use has no ownership of its caller's process exit code.
  const embedded = spawnSync(process.execPath, ["--input-type=module", "-e", `
    import assert from "node:assert/strict";
    const { default: cli } = await import(${JSON.stringify(entryUrl.href)});
    await cli.serve(${JSON.stringify(["run", "verify", ARC, LOOP, TURN, runs[0].id, "--json"])});
    assert.equal(process.exitCode ?? 0, 0);
  `], { cwd: project, encoding: "utf8" });
  assert.equal(embedded.status, 0, embedded.stdout + embedded.stderr);
  assert.equal(JSON.parse(embedded.stdout).status, "FAILED");
});
