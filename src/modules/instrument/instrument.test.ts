import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

test("the measuring CLI and subject revision may differ; another CLI must not rejudge a receipt", () => {
  const root = mkdtempSync(join(tmpdir(), "arc-instrument-"));
  const source = fileURLToPath(new URL("../../../", import.meta.url));
  const A = join(root, "A"), B = join(root, "B"), data = join(root, "subject");
  mkdirSync(A); mkdirSync(B); mkdirSync(data);
  const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const commit = (cwd: string) => {
    git(cwd, "add", ".");
    git(cwd, "-c", "user.name=Test", "-c", "user.email=test@example.test", "commit", "-m", "fixture");
    return git(cwd, "rev-parse", "HEAD");
  };
  const id = ["arc-000001", "loop-000001", "turn-000001", "run-000001"];
  const [arcId, loopId, turnId, runId] = id;
  const call = (cli: string, args: string[], input?: unknown, code = 0) => {
    const result = spawnSync(process.execPath, [join(cli, "src/composition/arc-loop.ts"), ...args, ...(input === undefined ? [] : ["--payload", JSON.stringify(input)]), "--json"], {
      cwd: data, encoding: "utf8",
    });
    assert.equal(result.status, code, result.stdout + result.stderr);
    return JSON.parse(result.stdout);
  };
  const observe = (cli: string, o: any, code = 0) =>
    call(cli,["arc","observe",arcId,"--address",o.address,"--facts",JSON.stringify(o.checks)],undefined,code);
  try {
    for (const dir of ["src", "package.json", "package-lock.json"])
      cpSync(join(source, dir), join(A, dir), { recursive: true });
    const testOnly = join(A, "src/modules/instrument/instrument.test.ts");
    const fixtures = join(A, "src/modules/instrument/fixtures");
    mkdirSync(fixtures, { recursive: true });
    const fixtureOnly = join(fixtures, "input.json");
    writeFileSync(fixtureOnly, "{}\n");
    git(A, "init"); const aRev = commit(A);
    git(B, "init");
    for (const dir of ["src", "package.json", "package-lock.json"])
      cpSync(join(A, dir), join(B, dir), { recursive: true });
    const runCode = join(B, "src/modules/run/index.ts");
    writeFileSync(runCode, readFileSync(runCode, "utf8").replace('return c.failedIds.length', 'return true || c.failedIds.length'));
    const bRev = commit(B);
    symlinkSync(join(source, "node_modules"), join(A, "node_modules"), "dir");
    symlinkSync(join(source, "node_modules"), join(B, "node_modules"), "dir");
    git(data, "init");
    writeFileSync(join(data, "subject.txt"), "subject candidate");
    const subjectRev = commit(data);
    // If source scanning were done eagerly, the unsupported symlink would make
    // even discovery and planning fail. Neither requires Git or instrument bytes.
    const unsupported = join(A, "src/modules", "unsupported");
    symlinkSync(join(A, "package.json"), unsupported);
    assert.equal(spawnSync(process.execPath, [join(A, "src/composition/arc-loop.ts"), "--help"], { cwd: data }).status, 0);
    assert.ok(call(A, ["arc", "verify", "--schema"]).args.properties.arc);
    call(A, ["arc","create","--ideal", "A result stays historical", "--criteria", JSON.stringify([{ id: "ISC-1", criterion: "The first result remains readable after the measuring CLI changes." }])]);
    call(A,["arc","plan",arcId,"--question","Does a new measuring program reinterpret old data?","--prediction",JSON.stringify({
      goal: "Keep both results", observation: "Policy may change", hypothesis: "Old result remains",
      alternative: "New policy rejudges it", intervention: "Separate checkouts", falsifier: "Old result replaced",
      checks:["Fixture passed"]})]);
    assert.equal(call(A, ["arc","assign",arcId,"--target","fixture","--revision",subjectRev], undefined, 2).code, "UNSUPPORTED_INSTRUMENT_FILE");
    rmSync(unsupported);
    const start = call(A, ["arc","assign",arcId,"--target","fixture","--revision",subjectRev]);
    assert.equal(start.assignment.instrument.gitRevision, aRev);
    assert.equal(start.assignment.revision, subjectRev);
    assert.notEqual(aRev, bRev);
    const observations = { address:start.address, checks: [{ id: "check-0001", outcome: "PASS", observed: "Fixture passed", evidence: "fixture" }] };
    const result = observe(A,observations);
    assert.equal(result.result.status, "SATISFIED");
    const original = join(data, ".arc-loop/arcs", arcId, "loops", loopId, "turns", turnId, "runs", runId);
    const originals = ["assignment.json", "observations.json", "result.json"].map(f => readFileSync(join(original, f)));
    assert.equal(call(B, ["arc","verify",arcId]).state,"HISTORICAL");
    assert.equal(observe(B,observations,2).code, "INSTRUMENT_MISMATCH");
    const row = call(B, ["arc","show",arcId]).loops[0].turns[0].runs[0];
    assert.equal(row.state, "HISTORICAL");
    assert.equal(row.status, result.result.status);
    assert.equal(row.instrument.gitRevision, aRev);
    // Local wording and test changes must not change the deterministic evaluator.
    writeFileSync(join(A, "src/skills/arc-loop/SKILL.md"), "locally edited agent guidance\n");
    writeFileSync(testOnly, readFileSync(testOnly, "utf8") + "\n// non-production change\n");
    writeFileSync(fixtureOnly, '{"updated":true}\n');
    writeFileSync(join(fixtures, "untracked.json"), "{}\n");
    writeFileSync(join(A, "src/modules/instrument/new.test.ts"), "// test only\n");
    assert.deepEqual(call(A, ["arc","verify",arcId]), result);
    const same = call(A, ["arc","assign",arcId,"--target","fixture","--revision",subjectRev,"--sample","run-000004"]);
    assert.deepEqual(same.assignment.instrument, start.assignment.instrument);
    const second = call(B, ["arc","assign",arcId,"--target","fixture","--revision",subjectRev,"--sample","run-000002"]);
    assert.equal(second.assignment.instrument.gitRevision, bRev);
    assert.equal(observe(B,{ ...observations, address:second.address }).result.status, "FAILED");
    assert.deepEqual(["assignment.json", "observations.json", "result.json"].map(f => readFileSync(join(original, f))), originals);
    writeFileSync(runCode, readFileSync(runCode, "utf8") + "\n// dirty instrument\n");
    const dirty = call(B, ["arc","assign",arcId,"--target","fixture","--revision",subjectRev,"--sample","run-000003"]);
    assert.equal(dirty.assignment.instrument.gitRevision, undefined);
    assert.notEqual(dirty.assignment.instrument.sourceSha256, second.assignment.instrument.sourceSha256);
    assert.equal(call(B, ["arc","verify",arcId,"--address",second.address]).state,"HISTORICAL");
    const schema = join(B, "src/modules/records/records.schema.json");
    writeFileSync(schema, readFileSync(schema, "utf8") + "\n");
    const schemaChanged = call(B, ["arc","assign",arcId,"--target","fixture","--revision",subjectRev,"--sample","run-000005"]);
    assert.equal(schemaChanged.assignment.instrument.gitRevision, undefined);
    assert.notEqual(schemaChanged.assignment.instrument.sourceSha256, dirty.assignment.instrument.sourceSha256);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("compiled instrument binds emitted bytes and declared dependency input, never a source Git revision", () => {
  const root = mkdtempSync(join(tmpdir(), "arc-compiled-instrument-"));
  const source = fileURLToPath(new URL("../../../", import.meta.url));
  try {
    for (const file of ["package.json", "package-lock.json"])
      cpSync(join(source, file), join(root, file));
    execFileSync(process.execPath, [
      join(source, "node_modules/typescript/bin/tsc"), "-p", join(source, "tsconfig.build.json"),
      "--outDir", join(root, "dist"),
    ], { cwd: source, stdio: "pipe" });
    cpSync(join(source, "src/modules/records/records.schema.json"), join(root, "dist/modules/records/records.schema.json"));
    cpSync(join(source, "package-lock.json"), join(root, "dist/dependency-input.json"));
    symlinkSync(join(source, "node_modules"), join(root, "node_modules"), "dir");
    const identify = () => {
      const result = spawnSync(process.execPath, ["--input-type=module", "-e",
        "import {identifyInstrument} from './dist/modules/instrument/index.js'; console.log(JSON.stringify(identifyInstrument()));",
      ], { cwd: root, encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
      return JSON.parse(result.stdout);
    };
    const compiled = identify();
    assert.match(compiled.sourceSha256, /^[0-9a-f]{64}$/);
    assert.equal(compiled.gitRevision, undefined);
    // Source and test-only bytes outside the deployed runtime are irrelevant.
    mkdirSync(join(root, "src"), { recursive: true });
    writeFileSync(join(root, "src/ignored.ts"), "not executed\n");
    assert.deepEqual(identify(), compiled);
    const runtime = join(root, "dist/modules/run/index.js");
    writeFileSync(runtime, readFileSync(runtime, "utf8") + "\n// actual compiled bytes changed\n");
    assert.notEqual(identify().sourceSha256, compiled.sourceSha256);
    // Root developer lock is not part of a shipped package.
    const changed = identify();
    rmSync(join(root, "package-lock.json"));
    assert.deepEqual(identify(), changed);
    const dependencyInput = join(root, "dist/dependency-input.json");
    writeFileSync(dependencyInput, readFileSync(dependencyInput, "utf8") + "\n");
    assert.notEqual(identify().sourceSha256, changed.sourceSha256);
    rmSync(dependencyInput);
    const missing = spawnSync(process.execPath, ["--input-type=module", "-e",
      "import {identifyInstrument} from './dist/modules/instrument/index.js'; identifyInstrument();",
    ], { cwd: root, encoding: "utf8" });
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /dist\/dependency-input\.json/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
