import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

test("the packed host declares its bundled provider's real version, not a local-only file: dependency", t => {
  const root=fileURLToPath(new URL("../../../",import.meta.url));
  const folder=mkdtempSync(join(tmpdir(),"arc-bundle-")); t.after(()=>rmSync(folder,{recursive:true,force:true}));
  // A deterministic artifact check. Full Git/tarball consumer installation and npm ls
  // are separately exercised on the release, without making unit tests query a registry.
  const report=JSON.parse(execFileSync("npm",["pack","--offline","--ignore-scripts","--pack-destination",folder,"--json"],{cwd:root,encoding:"utf8"}));
  // npm 11 returns an array; npm 12 keys the report by package name.
  const [packed] = Object.values<{ filename:string; bundled:string[]; files:{path:string}[] }>(report);
  assert.equal(Object.keys(report).length,1,"expected one packed project");
  const inspect=(name:string)=>JSON.parse(execFileSync("tar",["-xOzf",join(folder,packed.filename),"package/"+name],{encoding:"utf8"}));
  const owner=inspect("package.json");
  const source=JSON.parse(readFileSync(join(root,"src/tools/release-evidence/package.json"),"utf8"));
  assert.ok(packed.bundled.includes(source.name));
  assert.ok(!packed.files.some((f: {path:string})=>f.path.startsWith("src/tools/")),"one distributed provider copy");
  const box=inspect("node_modules/"+source.name+"/package.json");
  assert.equal(owner.dependencies[source.name],source.version);
  assert.equal(box.version,source.version); assert.deepEqual(box.dependencies,source.dependencies);
});
