import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const entryUrl = new URL("../../composition/arc-loop.ts", import.meta.url);
const entry = fileURLToPath(entryUrl);
const proposal = JSON.parse(readFileSync(new URL("./fixtures/delivery/turn-000001/proposal.json", import.meta.url), "utf8"));
const ARC = proposal.arcId, LOOP = proposal.loopId, TURN = proposal.turnId;

test("recording and verification are successful for every valid outcome on both transports", { timeout: 60000 }, async (t) => {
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
  ].flatMap((run, i) => [
    { ...run, transport: "cli" },
    { ...run, id: `run-${String(i+4).padStart(6,"0")}`, transport: "mcp" },
  ]).map(run => ({ ...run, payload: { ...start(run.id), checks: [first, run.check] } }));
  const pending = start("run-000007");
  const snapshot = () => Object.fromEntries(readdirSync(join(project,".arc-loop"),{recursive:true}).map(String).sort().flatMap(name => {
    const file = join(project,".arc-loop",name), stat = statSync(file);
    return stat.isFile() ? [[name, [readFileSync(file).toString("base64"), stat.ino, stat.mtimeMs]]] : [];
  }));
  const verifyArgs = (run: typeof runs[number], expect = run.payload.assignmentSha256) =>
    ["run", "verify", ARC, LOOP, TURN, run.id, "--expect", expect];
  const verifyInput = (run: typeof runs[number], expect = run.payload.assignmentSha256) =>
    ({ arc: ARC, loop: LOOP, turn: TURN, run: run.id, expect });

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
  const error = async (name:string, args:unknown) => {
    const reply = await tool(name, args);
    assert.ok(reply.error || reply.result?.isError, JSON.stringify(reply));
  };
  const success = async (name:string, args:unknown) => {
    const reply = await tool(name, args);
    assert.equal(reply.result.isError ?? false, false, JSON.stringify(reply));
    return JSON.parse(reply.result.content[0].text);
  };
  const observeInput = (o: any) => ({arc:o.arcId,loop:o.loopId,turn:o.turnId,run:o.runId,expect:o.assignmentSha256,payload:{measurements:[],manual:o.checks}});
  const recordArgs = (o: any) => ["run","observe",o.arcId??"",o.loopId??"",o.turnId??"",o.runId??"","--expect",o.assignmentSha256??"","--payload",JSON.stringify(observeInput(o).payload)];
  for (const run of runs) {
    // First submission independently exercises each transport, not just a retry.
    const result = run.transport === "cli"
      ? shell(recordArgs(run.payload))
      : await success("run_observe", observeInput(run.payload));
    assert.equal(result.status, run.result);
    assert.equal(child.exitCode, null, "valid domain result must not close server");
    const before = snapshot();
    assert.deepEqual(shell(verifyArgs(run)), result);
    assert.deepEqual(await success("run_verify", verifyInput(run)), result);
    assert.deepEqual(shell(recordArgs(run.payload)), result);
    assert.deepEqual(await success("run_observe", observeInput(run.payload)), result);
    const changed = {...run.payload, checks:[{...first,observed:"Conflicting replacement"},run.check]};
    shell(recordArgs(changed),2);
    await error("run_observe",observeInput(changed));
    assert.deepEqual(snapshot(),before,"verify, retry and conflict preserve all record bytes and file identity");
  }
  const before = snapshot();
  for (const payload of [{}, {...pending,checks:[first]}, {...pending,checks:[first,first]},
    {...pending,assignmentSha256:"0".repeat(64),checks:[first,runs[0].check]}]) {
    shell(recordArgs(payload),2);
    await error("run_observe",observeInput(payload));
    assert.deepEqual(snapshot(),before);
  }
  shell(["run","verify",ARC,LOOP,TURN,"run-000007","--expect",pending.assignmentSha256],2);
  await error("run_verify",{arc:ARC,loop:LOOP,turn:TURN,run:"run-000007",expect:pending.assignmentSha256});
  assert.equal(shell(verifyArgs(runs[0],"0".repeat(64)),2).code,"ANCHOR_MISMATCH");
  await error("run_verify",verifyInput(runs[0],"0".repeat(64)));
  const ledger = shell(["ledger",ARC]);
  assert.deepEqual(await success("ledger",{arc:ARC}),ledger);
  const rows = ledger.loops[0].turns[0].runs;
  assert.equal(rows.length,7);
  assert.equal(rows.find((r:{runId:string})=>r.runId==="run-000007").state,"AWAITING_RETURN");
  assert.equal(shell(["overview", ARC]).arcs[0].position.verdict,"unknown");
  assert.deepEqual(snapshot(),before);
  const discovery = await rpc("tools/list", {});
  assert.ok(discovery.result.tools.some((x: { name: string }) => x.name === "run_observe"));
  child.stdin.end();
  assert.deepEqual(await exited, [0, null], stderr);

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
