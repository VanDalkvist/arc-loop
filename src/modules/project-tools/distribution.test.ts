import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createProjectTools } from "./index.ts";

function install(root: string, name: string, ids: string[], label = name) {
  const d = join(root, "node_modules", name); mkdirSync(d, { recursive: true });
  const put = (f: string, v: unknown) => writeFileSync(join(d, f), JSON.stringify(v));
  put("package.json", { name, version: "1.0.0", type: "module", exports: {"./arc-loop-tools":"./catalog.json", "./run":"./run.mjs" } });
  put("catalog.json", { tools: ids.map(id=>({id,role:"guide",execution:"computational",purpose:"fixture "+id,inputSchema:{type:"object",properties:{},additionalProperties:false},entry:"./run",export:"run"})) });
  writeFileSync(join(d,"run.mjs"), `import{writeFileSync}from"node:fs";writeFileSync(new URL("./loaded",import.meta.url),"explicit invocation");export const run=()=>${JSON.stringify(label)};`);
  return d;
}
test("a shipped and an external package use the same project-owned lifecycle; absence is not an empty selection", async t => {
  const dir=mkdtempSync(join(tmpdir(),"arc-defaults-")); t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const project=join(dir,"consumer"), second=join(dir,"independent"), dist=join(dir,"host"); for (const p of [project,second,dist]) mkdirSync(p);
  const pkg=install(dist,"builtin-box",["first","second"]); install(project,"ordinary-package",["external"]); const optional=install(dist,"optional-box",["optional"]);
  const options={presentInputSchema:()=>{},distribution:{root:dist,packages:["builtin-box","optional-box","missing-package"],defaults:["builtin-box","missing-package"]}}, open=(cwd=project)=>createProjectTools(cwd,options);
  const config=join(project,"arc-loop.tools.json"); const host=open(), first=host.available().find(t=>t.id==="first")!;
  assert.deepEqual(host.available().map(x=>x.id),["first","second"]); assert.equal(existsSync(config),false); assert.equal(existsSync(join(pkg,"loaded")),false);
  assert.equal((await host.invoke(first,{})).result,"builtin-box");
  host.setEnabled("builtin-box",false,"first"); assert.equal(existsSync(config),true);
  await assert.rejects(()=>host.invoke(first,{}),/TOOL_NOT_ACTIVE/);
  assert.deepEqual(open().available().map(x=>x.id),["second"]);
  assert.deepEqual(open(second).available().map(x=>x.id),["first","second"]);
  assert.equal(existsSync(join(optional,"loaded")),false); assert.equal(host.add("optional-box")[0].id,"optional"); assert.equal((await host.invoke(host.available().find(t=>t.id==="optional")!,{})).result,"optional-box"); host.remove("optional-box");
  assert.equal(host.add("ordinary-package")[0].id,"external"); // the bundled package list is not an allowlist
  host.remove("builtin-box"); host.remove("ordinary-package"); assert.deepEqual(open().available(),[]);
  host.add("builtin-box","first"); assert.equal(open().available()[0].id,"first");
  host.archive("builtin-box","not used","first"); assert.deepEqual(open().available(),[]);
  assert.equal(open().list()[0].reason,"not used"); assert.throws(()=>open().add("builtin-box","first"),/ARCHIVED_REVISION/);
});
