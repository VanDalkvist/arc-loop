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
