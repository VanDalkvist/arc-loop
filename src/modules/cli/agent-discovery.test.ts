import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const entry = fileURLToPath(new URL("../../composition/arc-loop.ts", import.meta.url));
const skill = fileURLToPath(new URL("../../skills/arc-loop/SKILL.md", import.meta.url));

// Discovery must not read or write a real project or agent profile.
test("install exactly the authored skill; discover the project MCP tools and reject an empty record", { timeout: 30000 }, async (t) => {
  const temp = mkdtempSync(join(tmpdir(), "arc-agent-surface-"));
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
  // The consumer may have a same-named skill. Incur must resolve the CLI's copy.
  mkdirSync(join(project, "src/skills/arc-loop"), { recursive: true });
  writeFileSync(join(project, "src/skills/arc-loop/SKILL.md"), "consumer file, not the Arc Loop skill");
  const enable = spawnSync(process.execPath, [entry, "skills", "add", "--no-global", "--json"], { cwd: project, env, encoding: "utf8" });
  assert.equal(enable.status, 0, enable.stdout + enable.stderr);
  const local = join(project, ".agents", "skills");
  assert.deepEqual(readdirSync(local), ["arc-loop"]);
  assert.deepEqual(readFileSync(join(local, "arc-loop", "SKILL.md")), readFileSync(skill));

  const child = spawn(process.execPath, [entry, "--mcp"], { cwd: project, env, stdio: ["pipe", "pipe", "pipe"] });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  t.after(() => { child.stdin.destroy(); child.kill(); });
  let next = 0;
  async function rpc(method: string, params: unknown) {
    const id = ++next;
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    for (;;) {
      const row = await lines.next();
      assert.equal(row.done, false, "MCP server closed before replying");
      const reply = JSON.parse(row.value!);
      if (reply.id === id) return reply;
    }
  }
  const init = await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "arc-loop-integration-test", version: "1" } });
  assert.equal(init.result.serverInfo.name, "arc-loop");
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  const listing = await rpc("tools/list", {});
  const tools = listing.result.tools as { name: string; inputSchema: { properties: Record<string, unknown> } }[];
  assert.deepEqual(tools.map(x => x.name).sort(), ["decide", "ledger", "loop", "memory_add", "memory_archive", "memory_list", "open", "run_record", "run_start", "run_verify", "turn"]);
  for (const [name, field] of [["turn", "hypothesis"], ["run_record", "assignmentSha256"], ["decide", "resultSha256"], ["memory_add", "appliesWhen"]]) {
    const tool = tools.find(x => x.name === name)!;
    assert.ok(tool.inputSchema.properties.payload, name);
    assert.ok(JSON.stringify(tool.inputSchema).includes('"' + field + '"'), name + " must expose domain fields");
  }
  const rejected = await rpc("tools/call", { name: "turn", arguments: { payload: {} } });
  assert.ok(rejected.error || rejected.result?.isError, "empty payload rejected");
  assert.equal(existsSync(join(project, ".arc-loop")), false);
  const listEmpty = await rpc("tools/call", { name: "memory_list", arguments: {} });
  assert.equal(listEmpty.result.isError ?? false, false);
  assert.equal(existsSync(join(project, ".arc-loop")), false);
  const payload = {
    schemaVersion: 3, lessonId: "lesson-000001", statement: "The public entry caught the fixture change.",
    appliesWhen: "The entry is shared.", reconsiderWhen: "The public interface changes.",
    source: { kind: "reference", ref: "fixture:public-entry" },
  };
  const decode = (reply: any) => JSON.parse(reply.result.content[0].text);
  const created = decode(await rpc("tools/call", { name: "memory_add", arguments: { payload } }));
  assert.equal(created.lessonId, payload.lessonId);
  const visible = decode(await rpc("tools/call", { name: "memory_list", arguments: {} }));
  assert.equal(visible.entries[0].source.ref, "fixture:public-entry");
  const retired = decode(await rpc("tools/call", { name: "memory_archive", arguments: { lesson: payload.lessonId, reason: "Surface retired." } }));
  assert.equal(retired.reason, "Surface retired.");
  assert.deepEqual(decode(await rpc("tools/call", { name: "memory_list", arguments: {} })).entries, []);
  assert.equal(decode(await rpc("tools/call", { name: "memory_list", arguments: { archived: true } })).entries[0].lessonId, payload.lessonId);
});
