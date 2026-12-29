import { presentToolInput } from "../cli/project-tools.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createProjectTools } from "./index.ts";

const json = (path: string, value: unknown) => writeFileSync(path, JSON.stringify(value));
const schema = { type: "object", properties: { value: { type: "integer", minimum: 1 } }, required: ["value"], additionalProperties: false };
const tool = (id: string, role: "guide"|"sensor"|"gate", entry = "./tools") => ({
  id, role, execution: role === "guide" ? "inferential" : "computational",
  purpose: "Fixture tool " + id, inputSchema: schema, entry, export: role,
});
function provider(project: string, name: string, descriptors = [tool("guide-a","guide"), tool("sensor-a","sensor","./sensor")], version = "1.0.0") {
  const pkg = join(project, "node_modules", name);
  mkdirSync(pkg, { recursive: true });
  json(join(pkg, "package.json"), { name, version, type: "module", exports: {
    "./arc-loop-tools": "./catalog.json", "./tools": "./tools.mjs", "./sensor": "./sensor.mjs",
  } });
  json(join(pkg, "catalog.json"), { tools: descriptors });
  const code = (tag: string) => `import {writeFileSync} from "node:fs"; import {fileURLToPath} from "node:url";
writeFileSync(fileURLToPath(new URL("./loaded", import.meta.url)), "yes");
export async function guide(input, {settings,projectDir}) { return {tag:"${tag}",input,settings,projectDir}; }
export {guide as sensor, guide as gate};\n`;
  writeFileSync(join(pkg, "tools.mjs"), code("guide"));
  writeFileSync(join(pkg, "sensor.mjs"), code("sensor"));
  return pkg;
}
function fixture(t: { after: (fn: () => void) => void }) {
  const dir = mkdtempSync(join(tmpdir(), "arc-project-tools-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("a package supplies multiple independent roles without loading provider code in discovery", async t => {
  const dir = fixture(t), pkg = provider(dir,"toolbox"), core = createProjectTools(dir, { presentInputSchema: presentToolInput });
  const added = core.add("toolbox", undefined, { scale: 2 });
  assert.equal(added.length, 2);
  assert.deepEqual(core.available().map(b => [b.id,b.role,b.execution]), [["guide-a","guide","inferential"],["sensor-a","sensor","computational"]]);
  assert.equal(existsSync(join(pkg,"loaded")),false);
  assert.equal(core.list().length,2);
  const [guide, sensor] = core.available();
  await assert.rejects(() => core.invoke(guide,{value:0}), /INVALID_TOOL_INPUT/);
  assert.equal(existsSync(join(pkg,"loaded")),false);
  const reply = await core.invoke(guide,{value:4});
  assert.deepEqual(reply, {tool:{id:guide.id,package:"toolbox",version:"1.0.0",revision:guide.revision,role:"guide",execution:"inferential"},result:{tag:"guide",input:{value:4},settings:{scale:2},projectDir:dir}});
  assert.equal(existsSync(join(pkg,"loaded")), true);
  // A stale adapter cannot run a disabled/removed provider even if it has already been imported.
  core.setEnabled("toolbox",false,"guide-a");
  await assert.rejects(() => core.invoke(guide,{value:4}), /TOOL_NOT_ACTIVE/);
  assert.deepEqual(core.available().map(b=>b.id),["sensor-a"]);
  assert.equal((await core.invoke(sensor,{value:2})).tool.id,"sensor-a");
  core.setEnabled("toolbox",true,"guide-a");
  core.remove("toolbox","guide-a");
  await assert.rejects(() => core.invoke(guide,{value:4}), /TOOL_NOT_ACTIVE/);
  assert.deepEqual(core.available().map(b=>b.id),["sensor-a"]);
});

test("archive persists the pinned revision and its reason, while a new revision may be connected", async t => {
  const dir = fixture(t), pkg = provider(dir,"toolbox",[tool("guide-a","guide")]), core = createProjectTools(dir, { presentInputSchema: presentToolInput });
  core.add("toolbox","guide-a");
  const [old] = core.available();
  await core.invoke(old,{value:1});
  core.archive("toolbox","superseded","guide-a");
  assert.throws(() => core.remove("toolbox","guide-a"), /ARCHIVED_REVISION/);
  assert.throws(() => core.add("toolbox","guide-a"), /ARCHIVED_REVISION/);
  await assert.rejects(() => core.invoke(old,{value:1}), /TOOL_NOT_ACTIVE/);
  const changed = readFileSync(join(pkg,"tools.mjs"),"utf8").replace('tag:"guide"','tag:"new"');
  writeFileSync(join(pkg,"tools.mjs"),changed);
  const [fresh] = core.add("toolbox","guide-a",{updated:true});
  assert.notEqual(fresh.revision,old.revision);
  assert.equal((await core.invoke(fresh,{value:1})).result.tag,"new");
  await assert.rejects(() => core.invoke(old,{value:1}), /TOOL_NOT_ACTIVE/);
  core.remove("toolbox","guide-a");
  assert.deepEqual(core.list().map(r=>[r.state,r.revision,r.reason]), [["archived",old.revision,"superseded"]]);
  // Archive is readable even when its package no longer exists.
  rmSync(pkg,{recursive:true});
  assert.equal(core.list()[0].reason,"superseded");
});

test("collisions, package names, pin mismatch, missing entry and writer lock are explicit and isolated", async t => {
  const dir = fixture(t), pkg = provider(dir,"toolbox"), other = provider(dir,"other",[tool("other-gate","gate")]), collision = provider(dir,"collision",[tool("guide-a","guide")]);
  const core = createProjectTools(dir, { presentInputSchema: presentToolInput }), conf = join(dir,"arc-loop.tools.json");
  assert.throws(() => core.add("../toolbox"), /EXPECTED_INSTALLED_PACKAGE_NAME/);
  assert.throws(() => core.add("https://example.test/x"), /EXPECTED_INSTALLED_PACKAGE_NAME/);
  core.add("toolbox");
  core.add("other");
  const before = readFileSync(conf,"utf8");
  assert.throws(() => core.add("collision"), /TOOL_ID_ALREADY_CONNECTED/);
  assert.equal(readFileSync(conf,"utf8"),before);
  assert.equal(existsSync(join(collision,"loaded")),false);
  writeFileSync(conf+".lock","held");
  assert.throws(() => core.remove("other"), /PROJECT_TOOLS_WRITE_LOCKED/);
  assert.equal(readFileSync(conf,"utf8"),before);
  rmSync(conf+".lock");
  const bindings = core.available();
  // Remove one resolved entry without affecting a neighbor in the same package.
  rmSync(join(pkg,"sensor.mjs"));
  assert.deepEqual(core.available().map(b=>b.id),["other-gate","guide-a"]);
  await assert.rejects(() => core.invoke(bindings.find(b=>b.id==="sensor-a")!,{value:1}));
  writeFileSync(join(pkg,"tools.mjs"),"export const guide = () => 'changed';");
  assert.equal(core.list().find(b=>b.id==="guide-a")?.issue,"PROVIDER_REVISION_CHANGED");
  assert.deepEqual(core.available().map(b=>b.id),["other-gate"]);
  rmSync(other,{recursive:true});
  assert.equal(core.list().find(b=>b.id==="other-gate")?.issue,"PROVIDER_NOT_INSTALLED");
  assert.deepEqual(core.available(),[]);
  assert.equal(existsSync(join(pkg,"loaded")),false);
});

test("malformed schemas and JSON Schema constructs unsupported by the native adapter fail explicitly", t => {
  const dir = fixture(t), core = createProjectTools(dir, { presentInputSchema: presentToolInput });
  const pkg = provider(dir,"toolbox",[tool("guide-a","guide")]);
  const base = tool("guide-a","guide");
  json(join(pkg,"catalog.json"),{tools:[{...base,inputSchema:{type:"object",properties:{value:{type:"not-a-json-schema-type"}}}}]});
  assert.throws(() => core.add("toolbox"), /INVALID_PROVIDER_INPUT_SCHEMA/);
  json(join(pkg,"catalog.json"),{tools:[{...base,inputSchema:{...schema,not:{required:["value"]}}}]});
  // Valid JSON Schema, but unsupported by Incur's native Zod schema adapter.
  assert.throws(() => core.add("toolbox"), /INVALID_PROVIDER_INPUT_SCHEMA/);
  assert.equal(existsSync(join(dir,"arc-loop.tools.json")),false);
  assert.equal(existsSync(join(pkg,"loaded")),false);
});

test("host retains strict historical config validation and invokes the original JSON payload without transport defaults", async t => {
  const dir = fixture(t), pkg = provider(dir,"toolbox",[tool("guide-a","guide")]), core = createProjectTools(dir, { presentInputSchema: presentToolInput });
  const conf = join(dir,"arc-loop.tools.json");
  json(join(pkg,"catalog.json"),{tools:[{
    ...tool("guide-a","guide"), purpose:"  A guide  ",
    inputSchema:{...schema, properties:{...schema.properties, label:{type:"string",default:"transport default"}}},
  }]});
  assert.throws(() => core.add("toolbox",undefined,{bad:Infinity}), /INVALID_TOOL_SETTINGS/);
  const [binding] = core.add("toolbox",undefined,{nested:[null,{ok:true}]});
  assert.equal(binding.purpose,"A guide");
  const reply = await core.invoke(binding,{value:3});
  assert.deepEqual(reply.result.input,{value:3}); // JSON Schema default is an annotation, not input.
  await assert.rejects(() => core.invoke(binding,{value:3,x:true}), /INVALID_TOOL_INPUT/);
  const original = readFileSync(conf,"utf8");
  const parsed = JSON.parse(original);
  for (const bad of [
    {...parsed.connections[0], unexpected:"unknown"},
    {...parsed.connections[0], role:"unknown"},
    {...parsed.connections[0], inputSchema:{type:"string"}},
    {...parsed.connections[0], state:"archived"},
  ]) {
    json(conf,{...parsed, connections:[bad]});
    const bytes = readFileSync(conf,"utf8");
    assert.throws(() => core.list(), /INVALID_PROJECT_TOOLS_FILE/);
    await assert.rejects(() => core.invoke(binding,{value:3}), /INVALID_PROJECT_TOOLS_FILE/);
    assert.equal(readFileSync(conf,"utf8"),bytes);
  }
  writeFileSync(conf,original);
  core.archive("toolbox","previous version");
  const archived = readFileSync(conf,"utf8");
  rmSync(pkg,{recursive:true});
  assert.equal(core.list()[0].reason,"previous version");
  assert.equal(readFileSync(conf,"utf8"),archived);
});

test("project tools config JSON parsing keeps the last duplicate key like JSON.parse without rewriting", t => {
  const dir = fixture(t), providerDir = provider(dir, "toolbox", [tool("guide-a", "guide")]);
  const core = createProjectTools(dir, { presentInputSchema: presentToolInput });
  const conf = join(dir, "arc-loop.tools.json");
  core.add("toolbox", "guide-a");
  const original = readFileSync(conf, "utf8");
  const duplicated = original
    .replace('"schemaVersion": 1', '"schemaVersion": 2,\n  "schemaVersion": 1')
    .replace('"state": "active"', '"state": "archived",\n      "state": "active"');
  assert.notEqual(duplicated, original);
  writeFileSync(conf, duplicated);
  const rows = core.list();
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.state, "active");
  assert.equal(existsSync(join(providerDir, "loaded")), false);
  assert.equal(readFileSync(conf, "utf8"), duplicated);
  core.setEnabled("toolbox", false, "guide-a");
  const canonical = readFileSync(conf, "utf8");
  assert.equal(canonical.split('"schemaVersion"').length - 1, 1);
  assert.equal(canonical.split('"state"').length - 1, 1);
  assert.equal(core.list()[0]!.state, "disabled");
});
