import { presentToolInput } from "../cli/project-tools.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createProjectTools } from "./index.ts";

test("the public sample supplies three callable roles without linking any of them into Arc Loop", async t => {
  const root = mkdtempSync(join(tmpdir(), "arc-reference-example-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const name = "@arc-loop-example/rule-reference", pkg = join(root, "node_modules", name);
  mkdirSync(pkg, { recursive: true });
  cpSync(new URL("./fixtures/rule-reference/", import.meta.url), pkg, { recursive: true });
  const primary = "rules/example/AP-999.md";
  mkdirSync(join(root, "rules", "example"), { recursive: true });
  writeFileSync(join(root, "index.json"), JSON.stringify({ rules: [{ id: "AP-999", status: "reserved", path: primary }] }));
  writeFileSync(join(root, primary), '---\n{"id":"AP-999","status":"reserved"}\n---\nFixture rule.\n');
  const project = createProjectTools(root, { presentInputSchema: presentToolInput });
  project.add(name);
  const byRole = (role: string) => project.available().find(x => x.role === role)!;
  const rule = "AP-999";
  assert.ok((await project.invoke(byRole("guide"), { rule })).result.beforeCiting.length > 0);
  const observed = (await project.invoke(byRole("sensor"), { rule })).result;
  assert.equal(observed.sourceStatus, "reserved");
  const gate = byRole("gate");
  assert.equal((await project.invoke(gate, { rule, observation: observed })).result.judgement, "contradicted");
  assert.equal((await project.invoke(gate, { rule })).result.judgement, "unknown");
});
