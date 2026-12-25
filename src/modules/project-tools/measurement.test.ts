import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { presentToolInput } from "../cli/project-tools.ts";
import { createProjectTools } from "./index.ts";

const json = (path: string, value: unknown) => writeFileSync(path, JSON.stringify(value));
const schema = { type: "object", properties: { value: { type: "string" } }, required: ["value"], additionalProperties: false };
const descriptor = {
  id: "measure-a", role: "sensor", execution: "computational",
  purpose: "Fixture measurement sensor", inputSchema: schema,
  entry: "./sensor", export: "observe",
  measurement: {
    contract: "fixture-clean", criterion: "The assigned file is clean.",
    entry: "./contract", input: "input", interpret: "interpret",
  },
};
function provider(project: string, name: string, version = "1.0.0", tool: unknown = descriptor) {
  const pkg = join(project, "node_modules", name);
  mkdirSync(pkg, { recursive: true });
  json(join(pkg, "package.json"), { name, version, type: "module", exports: {
    "./arc-loop-tools": "./catalog.json", "./sensor": "./sensor.mjs", "./contract": "./contract.cjs",
  } });
  json(join(pkg, "catalog.json"), { tools: [tool] });
  writeFileSync(join(pkg, "sensor.mjs"), `import {writeFileSync} from "node:fs"; import {fileURLToPath} from "node:url";
writeFileSync(fileURLToPath(new URL("./handler-loaded", import.meta.url)), "yes");
export async function observe(input) { return { value: input.value, clean: true }; }\n`);
  writeFileSync(join(pkg, "contract.cjs"), `"use strict";
globalThis.__arc39ContractLoads = (globalThis.__arc39ContractLoads ?? 0) + 1;
exports.input = ({target}) => ({ value: target });
exports.interpret = (response, {target, revision}) => response && response.value === target && response.clean === true
  ? { outcome: "PASS", observed: "fixture clean 1/1", coverage: { target, revision } }
  : { outcome: "INCONCLUSIVE", observed: "fixture not confirmed" };
`);
  return pkg;
}
function fixture(t: { after: (fn: () => void) => void }) {
  const dir = mkdtempSync(join(tmpdir(), "arc-contract-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("a provider measurement contract is pinned, loaded only on demand and invalidates on change", async t => {
  const loads = () => (globalThis as Record<string, unknown>).__arc39ContractLoads as number | undefined;
  (globalThis as Record<string, unknown>).__arc39ContractLoads = 0;
  const dir = fixture(t), pkg = provider(dir, "measured"), core = createProjectTools(dir, { presentInputSchema: presentToolInput });
  const [binding] = core.add("measured");
  assert.equal(binding.measurement?.contract, "fixture-clean");
  assert.equal(binding.measurement?.criterion, "The assigned file is clean.");
  assert.match(binding.measurement!.fingerprint, /^[a-f0-9]{64}$/);
  assert.deepEqual(core.available().map(b => b.measurement), [binding.measurement]);
  assert.equal(existsSync(join(pkg, "handler-loaded")), false);
  assert.equal(loads(), 0);
  const contract = core.contract(binding);
  assert.equal(loads(), 1);
  assert.equal(existsSync(join(pkg, "handler-loaded")), false);
  assert.deepEqual(contract.tool, { id: "measure-a", package: "measured" });
  assert.deepEqual(contract.input({ target: "a.ts", revision: "r", source: "" }), { value: "a.ts" });
  assert.deepEqual(contract.interpret({ value: "a.ts", clean: true }, { target: "a.ts", revision: "r" }),
    { outcome: "PASS", observed: "fixture clean 1/1", coverage: { target: "a.ts", revision: "r" } });
  core.setEnabled("measured", false);
  assert.throws(() => core.contract(binding), /TOOL_NOT_ACTIVE/);
  assert.deepEqual(core.available(), []);
  core.setEnabled("measured", true);

  // Changing the contract implementation changes its fingerprint and pin; the cached module is reloaded.
  writeFileSync(join(pkg, "contract.cjs"), readFileSync(join(pkg, "contract.cjs"), "utf8")
    .replace("fixture clean 1/1", "fixture clean after change"));
  assert.equal(core.list().find(b => b.id === "measure-a")?.issue, "PROVIDER_REVISION_CHANGED");
  assert.deepEqual(core.available(), []);
  assert.throws(() => core.contract(binding), /PROVIDER_REVISION_CHANGED/);
  core.archive("measured", "changed contract");
  const [next] = core.add("measured");
  assert.notEqual(next.revision, binding.revision);
  assert.notEqual(next.measurement?.fingerprint, binding.measurement?.fingerprint);
  assert.equal(loads(), 1);
  assert.equal((core.contract(next).interpret({ value: "a.ts", clean: true }, { target: "a.ts", revision: "r" }) as { observed: string }).observed,
    "fixture clean after change");
  assert.equal(loads(), 2);
});

test("declared contracts require a resolvable CommonJS module with both pure exports", t => {
  const dir = fixture(t);
  let n = 0;
  const fresh = (prepare?: (pkg: string, catalog: string) => void) => {
    const project = join(dir, "p" + (++n));
    mkdirSync(project);
    const pkg = provider(project, "measured");
    prepare?.(pkg, join(pkg, "catalog.json"));
    return { tools: createProjectTools(project, { presentInputSchema: presentToolInput }), pkg };
  };
  for (const measurement of [
    { ...descriptor.measurement, contract: "Bad Id" },
    { ...descriptor.measurement, criterion: " \n" },
  ]) {
    const { tools } = fresh((_pkg, catalog) => json(catalog, { tools: [{ ...descriptor, measurement }] }));
    assert.throws(() => tools.add("measured"), /INVALID_PROVIDER_DESCRIPTOR/);
  }
  {
    const { tools } = fresh((_pkg, catalog) =>
      json(catalog, { tools: [{ ...descriptor, measurement: { ...descriptor.measurement, entry: "./sensor" } }] }));
    assert.throws(() => tools.add("measured"), /EXPECTED_PROVIDER_CONTRACT_CJS/);
  }
  {
    const { tools, pkg } = fresh();
    writeFileSync(join(pkg, "contract.cjs"), "exports.input = () => ({});\n");
    const [binding] = tools.add("measured");
    assert.throws(() => tools.contract(binding), /MISSING_PROVIDER_EXPORT/);
  }
  {
    const { tools } = fresh((_pkg, catalog) => json(catalog, { tools: [{ ...descriptor, measurement: undefined }] }));
    const [noContract] = tools.add("measured");
    assert.equal(noContract.measurement, undefined);
    assert.throws(() => tools.contract(noContract), /MEASUREMENT_CONTRACT_NOT_AVAILABLE/);
  }
  {
    const { tools, pkg } = fresh();
    writeFileSync(join(pkg, "helper.cjs"), "exports.tag = 'v1';\n");
    writeFileSync(join(pkg, "contract.cjs"), `"use strict";
const helper = require("./helper.cjs");
exports.input = ({target}) => ({ value: target });
exports.interpret = (response, {target, revision}) => ({ outcome: "PASS", observed: helper.tag, coverage: { target, revision } });
`);
    assert.throws(() => tools.add("measured"), /PROVIDER_CONTRACT_NOT_SELF_CONTAINED/);
  }
});

test("contract fingerprint covers the selected input/interpret exports as well as module bytes", t => {
  const dir = fixture(t), pkg = provider(dir, "selector"), catalog = join(pkg, "catalog.json");
  writeFileSync(join(pkg, "contract.cjs"), `"use strict";
const pick = (tag) => (response, {target, revision}) => ({ outcome: "PASS", observed: tag, coverage: { target, revision } });
const recipe = ({target}) => ({ value: target });
exports.input = recipe;
exports.interpret = pick("strict");
exports.loose = pick("loose");
`);
  const withInterpret = (interpret: string) => json(catalog, { tools: [{ ...descriptor,
    measurement: { ...descriptor.measurement, input: "input", interpret } }] });
  withInterpret("interpret");
  const first = createProjectTools(dir, { presentInputSchema: presentToolInput });
  const [strict] = first.add("selector");
  first.remove("selector", "measure-a");
  withInterpret("loose");
  const second = createProjectTools(dir, { presentInputSchema: presentToolInput });
  const [loose] = second.add("selector");
  assert.notEqual(strict.measurement?.fingerprint, loose.measurement?.fingerprint);
  assert.equal((second.contract(loose).interpret({}, { target: "a.ts", revision: "r" }) as { observed: string }).observed, "loose");
});
