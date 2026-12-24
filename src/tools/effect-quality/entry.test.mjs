import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, realpathSync, mkdirSync, rmSync, writeFileSync, readFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { observe } from "./entry.mjs";

const put=(p,s)=>{mkdirSync(dirname(p),{recursive:true});writeFileSync(p,typeof s==="string"?s:JSON.stringify(s));};
function fixture(t) {
  const parent=mkdtempSync(join(tmpdir(),"effect-file-"));t.after(()=>rmSync(parent,{recursive:true,force:true}));
  const root=join(parent,"project");put(join(root,"sample.ts"),"// separate trusted test file\n");
  const pkg=(name,data)=>{const dir=join(root,"node_modules",name);put(join(dir,"package.json"),{name,version:"1.0.0",...data});return dir};
  const real=pkg("effect",{version:"4.2.1"});pkg("typescript",{version:"5.9.3"});
  const install=(report,code=0)=>{const tool=pkg("@effect/language-service",{version:"0.87.5",bin:{"effect-language-service":"cli.cjs"}});
    // The adapter gets already-formatted upstream output; this is not a second implementation of a lint rule.
    put(join(tool,"cli.cjs"),"const a=process.argv.slice(2);if(a[0]!=='diagnostics'||a[1]!=='--file'||a[3]!=='--format'||a[4]!=='json'||a.length!==5)process.exit(19);process.stdout.write("+JSON.stringify(typeof report==="string"?report:JSON.stringify(report))+");process.exit("+code+");");
  };
  return {root, parent, install, call:()=>observe({file:"sample.ts"},{projectDir:root}),real};
}
const summary = (filesChecked=1,errors=0)=>({filesChecked,totalFiles:1,errors,warnings:0,messages:0});
test("official exit 1 can be measured evidence; diagnostic identity and path are preserved",async t=>{
  const f=fixture(t),path=realpathSync(join(f.root,"sample.ts"));const bytes=readFileSync(path);
  const diagnostic={file:path,start:125,length:21,line:5,column:3,endLine:5,endColumn:24,severity:"error",code:3,name:"floatingEffect",message:"This Effect value is neither yielded nor used in an assignment."};
  f.install({diagnostics:[diagnostic],summary:summary(1,1)},1);const r=await f.call();
  assert.equal(r.status,"observed");assert.equal(r.exitCode,1);assert.deepEqual(r.diagnostics,[{...diagnostic,file:"sample.ts"}]);assert.equal(r.versions["@effect/language-service"],"0.87.5");assert.deepEqual(readFileSync(path),bytes);
});
test("two empty reports distinguish one checked file from zero",async t=>{const f=fixture(t);
  f.install({diagnostics:[],summary:summary(1)});let r=await f.call();assert.equal(r.status,"observed");assert.deepEqual(r.diagnostics,[]);
  f.install({diagnostics:[],summary:summary(0)});r=await f.call();assert.equal(r.status,"unavailable");assert.equal(r.reason,"file-not-checked");assert.equal(r.summary.filesChecked,0);assert.ok(!("diagnostics" in r));
});
test("Effect compatibility is measured in the consumer, not inferred from the provider's installation",async t=>{
  const f=fixture(t);f.install({diagnostics:[],summary:summary(1)});
  assert.equal((await f.call()).status,"observed");
  put(join(f.real,"package.json"),{name:"effect",version:"3.0.0"});
  assert.equal((await f.call()).reason,"unsupported-project-toolchain");
  rmSync(f.real,{recursive:true});
  assert.equal((await f.call()).package,"effect");
});
test("absent tool, unsupported TS, malformed output, mismatched exit and outside files never imply clean",async t=>{
  const f=fixture(t);assert.equal((await f.call()).package,"@effect/language-service");
  f.install("not a JSON report");assert.equal((await f.call()).reason,"invalid-official-report");
  f.install({diagnostics:[],summary:{...summary(),warnings:1}});assert.equal((await f.call()).reason,"inconsistent-official-report");
  f.install({diagnostics:[],summary:summary()},1);assert.equal((await f.call()).reason,"inconsistent-official-report");
  f.install({diagnostics:[],summary:summary()},7);assert.equal((await f.call()).reason,"official-command-failed");
  put(join(f.root,"node_modules/typescript/package.json"),{name:"typescript",version:"7.0.0"});assert.equal((await f.call()).reason,"unsupported-project-toolchain");
  const outside=join(f.parent,"outside.ts");put(outside,"// unrelated");symlinkSync(outside,join(f.root,"link.ts"));
  await assert.rejects(observe({file:"link.ts"},{projectDir:f.root}),/outside project/);
  await assert.rejects(observe({file:"../outside.ts"},{projectDir:f.root}),/outside project/);
  assert.equal((await observe({file:"missing.ts"},{projectDir:f.root})).reason,"file-not-found");
});
