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
import { createToolsCommands } from ${JSON.stringify(adapter)};
let active = process.env.FIXTURE_ACTIVE !== "no";
const corrupt = process.env.FIXTURE_ACTIVE === "broken";
const binding = {
  id: "sample-probe", package: "fixture-tools", version: "1.0.0", revision: "0".repeat(64),
  role: "sensor", execution: "computational", purpose: "Measure a fixture",
  inputSchema: { type:"object", properties:{ count:{ type:"integer", minimum:1 } },
    required:["count"], additionalProperties:false },
};
const bindings = [binding, ...["list", "add", "call", "rule-source-observation"].map(id => ({ ...binding, id }))];
const tools = {
  add: (...args) => args, setEnabled: (...args) => args, remove: (...args) => args,
  archive: (...args) => args, list: () => { if (corrupt) throw Error("BROKEN_CONFIG"); return bindings; }, available: () => { if (corrupt) throw Error("BROKEN_CONFIG"); return active ? bindings : []; },
  invoke: async (target, input) => {
    if (!active) throw Error("TOOL_NOT_ACTIVE");
    if (input.count === 2) active = false;
    return { id: target.id, input };
  }
};
const cli = Cli.create("fixture", {format:"json",sync:false,update:false,mcp:{tools:{discovery:"direct"}}});
const owner = !["--mcp","--llms","--llms-full"].some(flag => process.argv.includes(flag));
cli.command(createToolsCommands(tools, {owner}));
cli.command("core", {run: () => ({core: true})});
await cli.serve(process.argv.slice(1), {exit: code => { process.exitCode = code; }});
`;

function shell(args: string[], active: boolean | "broken" = true) {
  return spawnSync(process.execPath, ["--input-type=module", "-e", fixture, "--", ...args], {
    encoding: "utf8", env: { ...process.env, FIXTURE_ACTIVE: active === "broken" ? "broken" : active ? "yes" : "no" },
  });
}

test("owner operations delegate typed JSON settings; agent command advertises the provider's actual input", () => {
  const owner = shell(["tools", "add", "fixture-tools", "--tool", "sample-probe", "--settings", '{"sample":5}']);
  assert.equal(owner.status, 0, owner.stderr + owner.stdout);
  assert.deepEqual(JSON.parse(owner.stdout), ["fixture-tools", "sample-probe", { sample: 5 }]);
  const schema = shell(["tools", "call", "sample-probe", "--schema", "--json"]);
  assert.equal(schema.status, 0, schema.stderr + schema.stdout);
  const input = JSON.parse(schema.stdout).options.properties.payload;
  assert.equal(input.properties.count.type, "integer");
  assert.deepEqual(input.required, ["count"]);
  assert.equal(input.additionalProperties, false);
  const valid = shell(["tools", "call", "sample-probe", "--payload", '{"count":1}']);
  assert.equal(valid.status, 0, valid.stderr + valid.stdout);
  assert.deepEqual(JSON.parse(valid.stdout), { id: "sample-probe", input: { count: 1 } });
  assert.notEqual(shell(["tools", "call", "sample-probe", "--payload", '{"count":"wrong"}']).status, 0);
  assert.notEqual(shell(["tools", "call", "sample-probe", "--payload", '{"count":1}'], false).status, 0);
});

test("one tools router separates owner verbs and same-named tool IDs; agent manifests exclude owner verbs", () => {
  const local = shell(["tools", "--help"]);
  assert.equal(local.status, 0, local.stderr + local.stdout);
  assert.match(local.stdout, /add\s+Attach/);
  assert.match(local.stdout, /call\s+Call an active tool/);
  const calls = shell(["tools", "call", "--help"]);
  assert.equal(calls.status, 0, calls.stderr + calls.stdout);
  assert.match(calls.stdout, /rule-source-observation/);
  for (const id of ["list", "add", "call", "rule-source-observation"]) {
    const reply = shell(["tools", "call", id, "--payload", '{"count":1}']);
    assert.equal(reply.status, 0, reply.stderr + reply.stdout);
    assert.deepEqual(JSON.parse(reply.stdout), {id, input: {count: 1}});
  }
  assert.equal(shell(["tools", "list"]).status, 0);
  assert.notEqual(shell(["project", "sample-probe", "--payload", '{"count":1}']).status, 0);
  const publicNames = ["tools call add", "tools call call", "tools call list", "tools call rule-source-observation", "tools call sample-probe"];
  for (const flag of ["--llms", "--llms-full"]) {
    const manifest = shell([flag, "--json"]);
    assert.equal(manifest.status, 0, manifest.stderr + manifest.stdout);
    assert.deepEqual(JSON.parse(manifest.stdout).commands.map((c: {name: string}) => c.name), ["core", ...publicNames]);
  }
});

test("empty or unreadable catalog preserves core and owner router without advertising phantom leaves", () => {
  for (const active of [false, "broken"] as const) {
    const core = shell(["core", "--json"], active);
    assert.equal(core.status, 0, core.stderr + core.stdout);
    assert.deepEqual(JSON.parse(core.stdout), {core: true});
    const add = shell(["tools", "add", "fixture-tools", "--json"], active);
    assert.equal(add.status, 0, add.stderr + add.stdout);
    assert.equal(JSON.parse(add.stdout)[0], "fixture-tools");
    const help = shell(["tools", "call", "--help"], active);
    assert.equal(help.status, 0, help.stderr + help.stdout);
    assert.doesNotMatch(help.stdout, /sample-probe/);
    const manifest = shell(["--llms", "--json"], active);
    assert.equal(manifest.status, 0, manifest.stderr + manifest.stdout);
    assert.deepEqual(JSON.parse(manifest.stdout).commands.map((c: {name: string}) => c.name), ["core"]);
  }
  const diagnostics = shell(["tools", "list"], "broken");
  assert.notEqual(diagnostics.status, 0);
  assert.match(diagnostics.stdout, /BROKEN_CONFIG/);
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
  assert.deepEqual(available.map((tool: {name: string}) => tool.name).sort(), ["core", "tools_call_add", "tools_call_call", "tools_call_list", "tools_call_rule-source-observation", "tools_call_sample-probe"]);
  const advertised = available.find((tool: {name: string}) => tool.name === "tools_call_sample-probe");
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
  assert.ok((await rpc("tools/list", {})).result.tools.some((tool: {name: string}) => tool.name === advertised.name));
  child.stdin.end();
  assert.deepEqual(await exit, [0, null]);
});

test("native MCP empty or unreadable tools catalog exposes only core without a generic tool endpoint", { timeout: 10000 }, async (t) => {
  for (const active of ["no", "broken"]) {
    const child = spawn(process.execPath, ["--input-type=module", "-e", fixture, "--", "--mcp"], {
      stdio: ["pipe", "pipe", "pipe"], env: {...process.env, FIXTURE_ACTIVE: active},
    });
    const lines = createInterface({input: child.stdout})[Symbol.asyncIterator]();
    const exit = once(child, "exit");
    t.after(() => { child.stdin.destroy(); if (child.exitCode === null) child.kill(); });
    let id = 0;
    async function rpc(method: string, params: unknown) {
      const current = ++id;
      child.stdin.write(JSON.stringify({jsonrpc: "2.0", id: current, method, params}) + "\n");
      for (;;) {
        const row = await lines.next();
        assert.equal(row.done, false);
        const reply = JSON.parse(row.value!);
        if (reply.id === current) return reply;
      }
    }
    assert.ok((await rpc("initialize", {protocolVersion: "2025-11-25", capabilities: {}, clientInfo: {name: "fixture", version: "1"}})).result);
    child.stdin.write(JSON.stringify({jsonrpc: "2.0", method: "notifications/initialized"}) + "\n");
    const list = await rpc("tools/list", {});
    assert.deepEqual(list.result.tools.map((tool: {name: string}) => tool.name), ["core"]);
    child.stdin.end();
    assert.deepEqual(await exit, [0, null]);
  }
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
  assert.deepEqual(JSON.parse(run(["arc","list", "--json"])), { arcs: [] });
  JSON.parse(run(["tools", "add", provider, "--tool", id, "--json"]));
  assertSkill();
  assert.match(run(["--llms", "--json"]), /tools call rule-citation-guide/);
  JSON.parse(run(["tools", "call", id, "--payload", '{"rule":"AP-001"}', "--json"]));
  assert.deepEqual(JSON.parse(run(["arc","list", "--json"])), { arcs: [] });
  assert.match(run(["skills", "list"]), /arc-loop/);
  JSON.parse(run(["tools", "disable", provider, "--tool", id, "--json"]));
  assert.doesNotMatch(run(["--llms", "--json"]), /tools call rule-citation-guide/);
  assert.deepEqual(JSON.parse(run(["arc","list", "--json"])), { arcs: [] });
  assertSkill();
  assert.match(run(["--help"]), /skills/);
  assert.match(run(["skills", "--help"]), /Sync skill files/);
});
