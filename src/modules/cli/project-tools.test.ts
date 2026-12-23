import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const adapter = new URL("./project-tools.ts", import.meta.url).href;
// Isolated transport fixture. There is no project configuration, provider installation or arc.
const fixture = `
import { Cli } from "incur";
import { createOwnerTools, createProjectCommands } from ${JSON.stringify(adapter)};
let active = process.env.FIXTURE_ACTIVE !== "no";
const binding = {
  id: "sample-probe", package: "fixture-tools", version: "1.0.0", revision: "0".repeat(64),
  role: "sensor", execution: "computational", purpose: "Measure a fixture",
  inputSchema: { type:"object", properties:{ count:{ type:"integer", minimum:1 } },
    required:["count"], additionalProperties:false },
};
const tools = {
  add: (...args) => args, setEnabled: (...args) => args, remove: (...args) => args,
  archive: (...args) => args, list: () => [binding], available: () => active ? [binding] : [],
  invoke: async (target, input) => {
    if (!active) throw Error("TOOL_NOT_ACTIVE");
    if (input.count === 2) active = false;
    return { id: target.id, input };
  }
};
const cli = Cli.create("fixture", {format:"json",sync:false,update:false,mcp:{tools:{discovery:"direct"}}});
const project = createProjectCommands(tools);
if (project) cli.command(project);
if (!process.argv.includes("--mcp")) cli.command(createOwnerTools(tools));
await cli.serve(process.argv.slice(1), {exit: code => { process.exitCode = code; }});
`;

function shell(args: string[], active = true) {
  return spawnSync(process.execPath, ["--input-type=module", "-e", fixture, "--", ...args], {
    encoding: "utf8", env: { ...process.env, FIXTURE_ACTIVE: active ? "yes" : "no" },
  });
}

test("owner operations delegate typed JSON settings; agent command advertises the provider's actual input", () => {
  const owner = shell(["tools", "add", "fixture-tools", "--tool", "sample-probe", "--settings", '{"sample":5}']);
  assert.equal(owner.status, 0, owner.stderr + owner.stdout);
  assert.deepEqual(JSON.parse(owner.stdout), ["fixture-tools", "sample-probe", { sample: 5 }]);
  const schema = shell(["project", "sample-probe", "--schema", "--json"]);
  assert.equal(schema.status, 0, schema.stderr + schema.stdout);
  const input = JSON.parse(schema.stdout).options.properties.payload;
  assert.equal(input.properties.count.type, "integer");
  assert.deepEqual(input.required, ["count"]);
  assert.equal(input.additionalProperties, false);
  const valid = shell(["project", "sample-probe", "--payload", '{"count":1}']);
  assert.equal(valid.status, 0, valid.stderr + valid.stdout);
  assert.deepEqual(JSON.parse(valid.stdout), { id: "sample-probe", input: { count: 1 } });
  assert.notEqual(shell(["project", "sample-probe", "--payload", '{"count":"wrong"}']).status, 0);
  assert.notEqual(shell(["project", "sample-probe", "--payload", '{"count":1}'], false).status, 0);
});

test("native MCP exposes structured input and retains domain rejection across the discovery snapshot", { timeout: 10000 }, async (t) => {
  const child = spawn(process.execPath, ["--input-type=module", "-e", fixture, "--", "--mcp"], {
    stdio: ["pipe", "pipe", "pipe"],
  });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const exit = once(child, "exit");
  t.after(() => { child.stdin.destroy(); if (child.exitCode === null) child.kill(); });
  let id = 0;
  async function rpc(method: string, params: unknown) {
    const current = ++id;
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: current, method, params }) + "\n");
    for (;;) {
      const row = await lines.next();
      assert.equal(row.done, false);
      const reply = JSON.parse(row.value!);
      if (reply.id === current) return reply;
    }
  }
  const init = await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "fixture", version: "1" } });
  assert.ok(init.result);
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  const list = await rpc("tools/list", {});
  const available = list.result.tools;
  assert.equal(available.length, 1);
  const advertised = available[0];
  assert.match(advertised.description, /Measure a fixture/);
  assert.match(advertised.description, /sensor.*computational/s);
  const input = advertised.inputSchema.properties.payload.anyOf.find((branch: {type: string}) => branch.type === "object");
  assert.equal(input.properties.count.type, "integer");
  assert.deepEqual(input.required, ["count"]);
  const call = (payload: unknown) => rpc("tools/call", { name: advertised.name, arguments: { payload } });
  const invalid = await call({ count: "wrong" });
  assert.ok(invalid.error || invalid.result?.isError);
  assert.doesNotMatch(JSON.stringify(invalid), /TOOL_NOT_ACTIVE/);
  const accepted = await call({ count: 2 });
  assert.equal(accepted.result.isError ?? false, false);
  assert.deepEqual(JSON.parse(accepted.result.content[0].text), { id: "sample-probe", input: { count: 2 } });
  const stale = await call({ count: 1 });
  assert.equal(stale.result.isError, true);
  assert.match(JSON.stringify(stale), /TOOL_NOT_ACTIVE/);
  assert.equal((await rpc("tools/list", {})).result.tools[0].name, advertised.name);
  child.stdin.end();
  assert.deepEqual(await exit, [0, null]);
});

test("authored native skill remains unchanged through attaching and disabling a project tool", { timeout: 30000 }, (t) => {
  const temp = mkdtempSync(join(tmpdir(), "arc-tool-skill-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const project = join(temp, "project"), home = join(temp, "home");
  const env = {
    ...process.env, HOME: home, USERPROFILE: home,
    XDG_CONFIG_HOME: join(home, ".config"), XDG_DATA_HOME: join(home, ".local/share"),
    XDG_CACHE_HOME: join(home, ".cache"), CODEX_HOME: join(home, ".codex"),
    CLAUDE_CONFIG_DIR: join(home, ".claude"), TMPDIR: join(temp, "tmp"),
  };
  for (const dir of [project, home, env.CODEX_HOME, env.CLAUDE_CONFIG_DIR, env.TMPDIR])
    mkdirSync(dir, { recursive: true });
  const provider = "@arc-loop-example/rule-reference", id = "rule-citation-guide";
  const localPackage = join(project, "node_modules", provider);
  mkdirSync(join(localPackage, ".."), { recursive: true });
  cpSync(fileURLToPath(new URL("../project-tools/fixtures/rule-reference", import.meta.url)), localPackage, { recursive: true });
  const entry = fileURLToPath(new URL("../../composition/arc-loop.ts", import.meta.url));
  function run(args: string[]) {
    const result = spawnSync(process.execPath, [entry, ...args], { cwd: project, env, encoding: "utf8" });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.doesNotMatch(result.stdout + result.stderr, /Skills are out of date/);
    return result.stdout;
  }
  run(["skills", "add", "--no-global", "--json"]);
  const skillDir = join(project, ".agents", "skills");
  const installed = join(skillDir, "arc-loop", "SKILL.md");
  const authored = readFileSync(new URL("../../skills/arc-loop/SKILL.md", import.meta.url));
  const assertSkill = () => {
    assert.deepEqual(readdirSync(skillDir), ["arc-loop"]);
    assert.deepEqual(readFileSync(installed), authored);
  };
  assertSkill();
  assert.deepEqual(JSON.parse(run(["overview", "--json"])), { arcs: [] });
  JSON.parse(run(["tools", "add", provider, "--tool", id, "--json"]));
  assertSkill();
  assert.match(run(["--llms", "--json"]), /project rule-citation-guide/);
  JSON.parse(run(["project", id, "--payload", '{"rule":"AP-001"}', "--json"]));
  assert.deepEqual(JSON.parse(run(["overview", "--json"])), { arcs: [] });
  assert.match(run(["skills", "list"]), /arc-loop/);
  JSON.parse(run(["tools", "disable", provider, "--tool", id, "--json"]));
  assert.doesNotMatch(run(["--llms", "--json"]), /project rule-citation-guide/);
  assert.deepEqual(JSON.parse(run(["overview", "--json"])), { arcs: [] });
  assertSkill();
  assert.match(run(["--help"]), /skills/);
  assert.match(run(["skills", "--help"]), /Sync skill files/);
});
