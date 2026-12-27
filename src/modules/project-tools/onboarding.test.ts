import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {spawnSync} from "node:child_process";
import assert from "node:assert/strict";
import test from "node:test";

const read = (file:string) => readFileSync(new URL("../../../" + file, import.meta.url), "utf8");
const guide = read("docs/installation.md");
const readme = read("README.md");
const blocks = (doc:string) => [...doc.matchAll(/\x60\x60\x60sh\n([\s\S]*?)\x60\x60\x60/g)].map(m=>m[1]);
const [resolve,pack,local] = blocks(guide);
assert.ok(resolve && pack && local, "Installation guide must contain resolver, packing and local-install examples");
const global = guide.match(/\x60(npm install --global [^\x60]+)\x60/)?.[1];
assert.ok(global, "Installation guide must contain a global-install example");

function scratch(t: {after: (fn:()=>void)=>void}) {
  const dir=mkdtempSync(join(tmpdir(),"arc-onboarding-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function sh(cwd:string,script:string,env:Record<string,string>={}) {
  return spawnSync("sh",["-c",script],{cwd,encoding:"utf8",env:{...process.env,...env}});
}
function success(p: ReturnType<typeof sh>) {
  assert.equal(p.status,0,p.stdout+p.stderr);
}
function git(cwd:string,...args:string[]) {
  const p=spawnSync("git",args,{cwd,encoding:"utf8"});
  assert.equal(p.status,0,p.stdout+p.stderr);
  return p.stdout.trim();
}
function fixture(root:string,stable=true) {
  const source=join(root,"source");mkdirSync(source);
  git(source,"init","-q");
  git(source,"-c","user.name=Fixture","-c","user.email=fixture@example.invalid","commit","--allow-empty","-qm","tagged");
  const tagged=git(source,"rev-parse","HEAD");
  for (const tag of ["v99.0.0-rc.1","v98.0.0+build","v097.0.0","preview"]) git(source,"tag",tag);
  if(stable) {
    git(source,"tag","v2.9.9");git(source,"tag","v2.10.0");
    git(source,"-c","user.name=Fixture","-c","user.email=fixture@example.invalid","tag","-a","v10.1.0","-m","stable");
  }
  git(source,"-c","user.name=Fixture","-c","user.email=fixture@example.invalid","commit","--allow-empty","-qm","untagged main");
  return {source,tagged,env:{FIXTURE:source,FIXTURE_URL:pathToFileURL(source).href}};
}
function resolver(doc=resolve) {
  // Exercise the actual documented shell block against a disposable local remote.
  // Change only the origin; do not mock git version sorting or ref resolution.
  const source="remote=https://github.com/VanDalkvist/arc-loop.git";
  assert.ok(doc.includes(source),"Installation must use the Arc Loop source");
  return doc.replace(source,'remote="$FIXTURE_URL"');
}
test("installation resolves the latest stable tag, not prerelease or untagged main, and verifies its object",t=>{
  assert.ok(readme.includes("(docs/installation.md)"),"README must link to the public installation guide");
  assert.doesNotMatch(guide, /#semver:|arc-loop-[\w.+-]+\.tgz|--branch v\d/,"Do not reintroduce a competing Git dependency or a pinned archive/tag");
  const root=scratch(t), f=fixture(root);
  const p=sh(root,resolver(),f.env);success(p);
  assert.match(p.stdout,/Tag: v10\.1\.0(?:\n|$)/);
  assert.equal(git(join(root,"arc-loop-release"),"rev-parse","HEAD"),f.tagged);
  assert.equal(git(join(root,"arc-loop-release"),"rev-parse","refs/tags/v10.1.0"),git(f.source,"rev-parse","refs/tags/v10.1.0"));
});
test("installation stops without a stable tag or when the selected ref moves",t=>{
  const noStable=scratch(t), missing=fixture(noStable,false);
  const a=sh(noStable,resolver(),missing.env);
  assert.notEqual(a.status,0);assert.match(a.stderr,/No stable Arc Loop tag found/);
  assert.equal(existsSync(join(noStable,"arc-loop-release")),false);
  const root=scratch(t), moved=fixture(root);
  // A concurrent ref change after ls-remote, before clone, must not become the trusted selection.
  assert.ok(resolve.includes("git clone"),"Resolver must clone the selected tag");
  const script=resolver().replace("git clone",'git -C "$FIXTURE" tag -f "$tag" HEAD >&2\ngit clone');
  const b=sh(root,script,moved.env);
  assert.notEqual(b.status,0);assert.doesNotMatch(b.stdout,/Tag: v10\.1\.0/);
  assert.equal(git(join(root,"arc-loop-release"),"rev-parse","HEAD"),git(moved.source,"rev-parse","HEAD"));
});
test("packing and both install examples use the actual archive; stale names or changed vendor bytes fail",t=>{
  const root=scratch(t);
  const stub = [
    "set -e",
    "npm() {",
    '  case "$1" in',
    '    ci) test "$#" -eq 1;;',
    '    pack) test "$#" -eq 2; test "$2" = --silent; printf %s fixture > "$EXPECTED"; printf "%s\\n" "$EXPECTED";;',
    '    install) test "$#" -eq 3; case "$2" in',
    '      --save-dev) test "$3" = "./vendor/$EXPECTED"; cmp "$archive" "$3";;',
    '      --global) test "$3" = "$archive"; test -f "$3";;',
    '      *) return 1;; esac; printf "%s\\n" "$2" > "$MARKER";;',
    '    *) return 1;;',
    "  esac",
    "}"
  ].join("\n");
  function exercise(name:string,install:string,expected:string,collision=false) {
    const dir=join(root,name);mkdirSync(dir);
    const project=join(dir,"project");mkdirSync(project);
    const marker=join(dir,"installed");
    if (collision) {mkdirSync(join(project,"vendor"));writeFileSync(join(project,"vendor",expected),"different bytes");}
    const p=sh(dir,stub+"\n"+pack+'\ncd "$PROJECT"\n'+install,{EXPECTED:expected,PROJECT:project,MARKER:marker});
    return {p,marker,project};
  }
  for(const [name,install,mode,filename] of [
    ["local",local,"--save-dev","arc-loop-10.1.0.tgz"],
    ["global",global,"--global","arc-loop-42.0.1.tgz"]
  ]) {
    const result=exercise(name,install!,filename);success(result.p);
    assert.equal(readFileSync(result.marker,"utf8").trim(),mode);
  }
  for(const [name,install] of [
    ["stale-local",local.replace('npm install --save-dev "./vendor/$filename"',"npm install --save-dev ./vendor/arc-loop-0.0.0.tgz")],
    ["stale-global",global!.replace('"$archive"',"./arc-loop-0.0.0.tgz")]
  ]) {
    const result=exercise(name,install,"arc-loop-10.1.0.tgz");
    assert.notEqual(result.p.status,0);assert.equal(existsSync(result.marker),false);
  }
  const bad=exercise("different-existing-vendor",local,"arc-loop-10.1.0.tgz",true);
  assert.notEqual(bad.p.status,0);assert.equal(existsSync(bad.marker),false);
  assert.equal(readFileSync(join(bad.project,"vendor","arc-loop-10.1.0.tgz"),"utf8"),"different bytes");
});
test("README preparation and promise example run through the native CLI; search/detail and invalid command are distinct",t=>{
  const entry=fileURLToPath(new URL("../../composition/arc-loop.ts",import.meta.url));
  const root=scratch(t);
  function exercise(doc:string,name:string) {
    const cwd=join(root,name);mkdirSync(cwd);
    const [prepare,example]=blocks(doc);
    assert.ok(prepare&&example,"README must include preparation and a promise example");
    const stub=[
      "set -e",
      'npm() { test "$1" = exec; test "$2" = --; test "$3" = arc-loop; shift 3; "$NODE" "$ENTRY" "$@" --json; }'
    ].join("\n");
    const env={NODE:process.execPath,ENTRY:entry};
    const p=sh(cwd,stub+"\n"+prepare,env);
    success(p);JSON.parse(p.stdout);assert.equal(existsSync(join(cwd,".arc-loop")),false);
    const q=sh(cwd,stub+"\n"+example,env);
    return {cwd,q};
  }
  const {cwd,q}=exercise(readme,"documented");success(q);
  const run=(argv:string[])=>{
    const p=spawnSync(process.execPath,[entry,...argv,"--json"],{cwd,encoding:"utf8"});
    assert.equal(p.status,0,p.stdout+p.stderr);return JSON.parse(p.stdout);
  };
  const list=run(["arc","list","--query","report"]),show=run(["arc","show","arc-000001"]);
  assert.equal(list.selection.kind,"one-match");
  assert.equal(list.arcs[0].arcId,show.arcId);
  assert.equal(show.idealState,"Recipient can read the report");
  assert.equal(show.loops[0].turns[0].hypothesis,"Report available");
  assert.ok(readme.includes("arc create"));
  const broken=exercise(readme.replace("arc create","NO_SUCH_COMMAND"),"invented");
  assert.notEqual(broken.q.status,0);
});
