import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Check the public commands, not historical release examples in the research notes.
const read = (file:string) => readFileSync(new URL("../../../" + file, import.meta.url), "utf8");
const {version} = JSON.parse(read("package.json"));
const onboarding = read("README.md").split("### Подключение")[1]?.split("Из корня проекта")[0] ?? "";

function check(text:string, release:string) {
  const archive = `arc-loop-${release}.tgz`;
  assert.ok(text.includes(`--branch v${release} https://github.com/VanDalkvist/arc-loop.git`), `README: source tag must be v${release}`);
  assert.ok(text.includes(`archive="$PWD/$(npm pack --silent)"`), "README: use the freshly packed archive");
  assert.ok(text.includes(`npm install --save-dev ./vendor/${archive}\n`), `README: local install must use ${archive}`);
  assert.ok(text.includes('`npm install --global "$archive"`'), "README: global install must use the same archive");
  for (const [file] of text.matchAll(/arc-loop-[\w.+-]+\.tgz/g)) assert.equal(file, archive, `README: stale archive ${file}`);
  assert.doesNotMatch(text, /#semver:/, "README: do not reintroduce a competing Git dependency on npm 12");
}

test("README local and global onboarding use the package release", () => check(onboarding,version));
test("a stale local example, a stale global example and an unreflected bump are detected separately", () => {
  assert.throws(() => check(onboarding.replace(/--save-dev \.\/vendor\/[^\n]+/,"--save-dev ./vendor/arc-loop-0.0.0.tgz"),version), /local install/);
  assert.throws(() => check(onboarding.replace('--global "$archive"','--global ./arc-loop-0.0.0.tgz'),version), /global install/);
  assert.throws(() => check(onboarding,"9999.0.0"), /source tag/);
});

test('README first search and detail commands run against an existing promise; invented commands fail',()=>{
  const entry=fileURLToPath(new URL('../../composition/arc-loop.ts',import.meta.url));
  const cwd=mkdtempSync(join(tmpdir(),'arc-readme-'));
  try {
    const run=(argv:string[])=>{
      const p=spawnSync(process.execPath,[entry,...argv],{cwd,encoding:'utf8'});
      assert.equal(p.status,0,`README command failed: ${argv.join(' ')} ${p.stdout}`);
      return JSON.parse(p.stdout);
    };
    const promise=run(['arc','create','--ideal','Read report','--criteria','[{"id":"ISC-1","criterion":"Readable"}]','--json']);
    const exercise=(doc:string)=>{
      const lines=doc.split('Из корня проекта')[1].split('```sh\n')[1].split('```')[0].trim().split('\n');
      const [list,show]=lines.map(line=>{
        assert.match(line,/^npm exec -- arc-loop /);
        return run(line.split(' ').slice(4));
      });
      assert.equal(list.selection.kind,'one-match');
      assert.equal(list.arcs[0].arcId,promise.arcId);
      assert.equal(show.idealState,promise.idealState);
    };
    const doc=read('README.md');
    exercise(doc);
    assert.throws(()=>exercise(doc.replace('arc list --query','NO_SUCH_COMMAND --query')),/README command failed/);
  } finally {rmSync(cwd,{recursive:true,force:true})}
});
