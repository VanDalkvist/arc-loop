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
  assert.deepEqual(tools.map(x => x.name).sort(), ["arc_assess","arc_assign","arc_check","arc_create","arc_decide","arc_list","arc_observe","arc_plan","arc_show","arc_verify", "history_case", "history_compare", "history_runs", "history_vision", "memory_add", "memory_archive", "memory_list", "memory_show", "prepare", "tools_call_git-release-claim", "tools_call_git-release-observation", "tools_call_isa-draft-guide", "tools_call_isa-draft-review", "tools_call_semver-change-guide", "vision_change", "vision_compare", "vision_record", "vision_review", "vision_show"]);
  for (const [name, field] of [["arc_assess", "criterionId"], ["arc_plan", "hypothesis"], ["arc_observe", "observed"], ["arc_decide", "reason"], ["memory_add", "appliesWhen"], ["vision_record", "criteria"]]) {
    const tool = tools.find(x => x.name === name)!;
    assert.ok(tool.inputSchema.properties, name);
    assert.ok(JSON.stringify(tool.inputSchema).includes('"' + field + '"'), name + " must expose domain fields");
  }
  const rejected = await rpc("tools/call", { name: "arc_plan", arguments: { prediction: {} } });
  assert.ok(rejected.error || rejected.result?.isError, "empty payload rejected");
  assert.equal(existsSync(join(project, ".arc-loop")), false);
  const listEmpty = await rpc("tools/call", { name: "memory_list", arguments: {} });
  assert.equal(listEmpty.result.isError ?? false, false);
  assert.equal(existsSync(join(project, ".arc-loop")), false);
  const overview = await rpc("tools/call", { name: "arc_list", arguments: {} });
  assert.deepEqual(JSON.parse(overview.result.content[0].text), { arcs: [] });
  assert.equal(existsSync(join(project, ".arc-loop")), false);
  for (const argv of [[], ["--json"], ["arc","list", "--json"]]) {
    const rootOverview = spawnSync(process.execPath, [entry, ...argv], { cwd: project, env, encoding: "utf8" });
    assert.equal(rootOverview.status, 0, rootOverview.stdout + rootOverview.stderr);
    assert.deepEqual(JSON.parse(rootOverview.stdout), { arcs: [] });
  }
  assert.equal(existsSync(join(project, ".arc-loop")), false);
  const renderInProject = () => spawnSync(process.execPath, ["--input-type=module", "-e", `
    Object.defineProperty(process.stdout, "isTTY", { value: true });
    const { default: cli } = await import(${JSON.stringify(new URL("../../composition/arc-loop.ts", import.meta.url).href)});
    await cli.serve([]);
  `], { cwd: project, env, encoding: "utf8" });
  const ttyOverview = renderInProject();
  assert.equal(ttyOverview.status, 0, ttyOverview.stdout + ttyOverview.stderr);
  assert.match(ttyOverview.stdout, /пока нет арок проекта/);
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
  assert.equal(visible.entries[0].id, payload.lessonId);
  assert.equal(visible.entries[0].heading, payload.statement);
  assert.equal(visible.entries[0].headingSource, "statement");
  assert.equal("statement" in visible.entries[0], false);
  const detail = decode(await rpc("tools/call", { name: "memory_show", arguments: { lesson: payload.lessonId } }));
  assert.equal(detail.source.ref, "fixture:public-entry");
  assert.equal(detail.statement, payload.statement); assert.equal(detail.archived, false);
  const retired = decode(await rpc("tools/call", { name: "memory_archive", arguments: { lesson: payload.lessonId, reason: "Surface retired." } }));
  assert.equal(retired.reason, "Surface retired.");
  assert.deepEqual(decode(await rpc("tools/call", { name: "memory_list", arguments: {} })).entries, []);
  assert.equal(decode(await rpc("tools/call", { name: "memory_list", arguments: { archived: true } })).entries[0].id, payload.lessonId);
  assert.equal(decode(await rpc("tools/call", { name: "memory_show", arguments: { lesson: payload.lessonId } })).archived, true);
  const arcId = "arc-000001", ideal = "Each fixture arc shows a visible outcome.";
  const criterion = { id: "ISC-1", criterion: "The fixture recipient sees the intended outcome." };
  const openSchema = tools.find(t => t.name === "arc_create")!.inputSchema;
  assert.ok(JSON.stringify(openSchema.properties.criteria).includes('"criterion"'));
  assert.ok((openSchema as {required?: string[]}).required?.includes("criteria"));
  const incomplete = await rpc("tools/call", { name: "arc_create", arguments: { ideal } });
  assert.ok(incomplete.error || incomplete.result?.isError);
  const opened = await rpc("tools/call", { name: "arc_create", arguments: { ideal, criteria: [criterion] } });
  assert.equal(opened.result.isError ?? false, false);
  assert.deepEqual(readdirSync(join(project, ".arc-loop", "arcs", arcId)), ["arc.json"]);
  const current = decode(await rpc("tools/call", { name: "arc_list", arguments: {} }));
  assert.equal(current.arcs[0].idealState, ideal);
  assert.deepEqual(current.arcs[0].criteria, [criterion]);
  assert.deepEqual(current.arcs[0].criteriaOrigin, {kind:"at-open"});
  assert.equal(current.arcs[0].position.verdict, "unknown");
  const human = renderInProject();
  assert.equal(human.status, 0, human.stdout + human.stderr);
  for (const fragment of [arcId, "Идеальный результат", ideal, "Критерии", criterion.id, criterion.criterion, "Сейчас", "пока неизвестно", "Основания"])
    assert.ok(human.stdout.includes(fragment), `Missing human text: ${fragment}`);
  assert.ok(!human.stdout.includes('"arcs"'), "TTY should not return JSON");

});
