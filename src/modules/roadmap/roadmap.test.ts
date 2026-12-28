import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, mkdirSync, chmodSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openStore } from "../artifact-store/index.ts";
import { createInquiry } from "../inquiry/index.ts";
import { createArcOutcomes } from "../arc-outcome/index.ts";
import { digest } from "../records/index.ts";
import { readRoadmap, renderRoadmap } from "./index.ts";

test("roadmap projects actual decisions, excludes fixtures, and does not infer a verdict from a green run", t => {
  const root = mkdtempSync(join(tmpdir(), "roadmap-"));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  const store = openStore(root);
  const inquiry = createInquiry(store, () => ({sourceSha256:"b".repeat(64)}), () => undefined);
  const outcome = createArcOutcomes(store, inquiry);
  const arcId = "arc-000001", loopId = "loop-000001", turnId = "turn-000001";
  const ids = {arcId, loopId, turnId};
  const criteria = [{id:"ISC-1", criterion:"The subscriber sees the report"}];
  inquiry.open(arcId, "A subscriber sees the report.", criteria);
  inquiry.open("arc-000002", "A later promise.", criteria);
  const nested = join(root, "docs", "research", "fixture");
  mkdirSync(nested, {recursive: true});
  createInquiry(openStore(nested), () => ({sourceSha256:"b".repeat(64)}), () => undefined)
    .open("arc-000003", "Nested fixture must be invisible.", criteria);
  mkdirSync(join(root, ".arc-loop", "arcs", "arc-000003"));
  inquiry.openLoop(ids,"Can the subscriber open it?");
  const checkId = "check-0001";
  inquiry.propose({schemaVersion:2, ...ids, goal:"Report available", observation:"Report not yet opened",
    hypothesis:"Read confirms delivery", alternative:"Only queued", intervention:"Open report",
    falsifier:"Report unavailable", checks:[{id:checkId, criterion:criteria[0]!.criterion}]});
  const run = {...ids, runId:"run-000001"};
  const a = inquiry.start(run,"fixture-target","rev1");
  const result = inquiry.record({...a.observations,
    checks:[{id:checkId,outcome:"PASS",observed:"Read-back matched.",evidence:"fixture:report"}]});
  assert.equal(result.status, "SATISFIED");
  const first = readRoadmap(root);
  assert.deepEqual(first.map(e=>[e.arc.arcId,e.status,e.started]),[
    [arcId,"unknown",true],["arc-000002","unknown",false],
  ]);
  assert.match(renderRoadmap(first),/🟡 В работе или открыто · 1/u);
  const initial = renderRoadmap(first);
  assert.doesNotMatch(initial,/Nested fixture/u);
  assert.match(initial,/\*\*0 из 2 арок достигнуто\*\*/u);
  const headings = [...initial.matchAll(/^## (.+)$/gmu)].map(m=>m[1]);
  assert.deepEqual(headings,["🟡 В работе или открыто · 1","⚪ Запланировано · 1","🔴 Не достигнуто · 0","🟢 Достигнуто · 0"]);
  assert.match(initial,/\[Арка 1\]\(\.arc-loop\/arcs\/arc-000001\/arc.json\).*A subscriber sees the report\./u);
  assert.match(initial,/\[Арка 2\].*A later promise\./u);
  const evidence = [{...run, checkId, criterionId:"ISC-1", resultSha256:digest(result)}];
  const base = {schemaVersion:3,arcId,summary:"Report read-back observed.",evidence};
  outcome.assess({...base,decisionId:"decision-000001",verdict:"reached"});
  const reached = renderRoadmap(readRoadmap(root));
  assert.match(reached,/🟢 Достигнуто · 1/u);
  assert.match(reached,/decision-000001\/arcAssessment.json/u);
  assert.equal(reached, renderRoadmap(readRoadmap(root)));
  outcome.assess({...base,decisionId:"decision-000002",verdict:"not_reached",summary:"Later decision changes recorded outcome."});
  const latest = renderRoadmap(readRoadmap(root));
  assert.match(latest,/🟢 Достигнуто · 0/u);
  assert.match(latest,/🔴 Не достигнуто · 1/u);
  assert.match(latest,/decision-000002\/arcAssessment.json/u);
  assert.doesNotMatch(latest,/decision-000001\/arcAssessment.json/u);
  // Remove original factual integrity, not a new domain verdict.
  const path = join(root,".arc-loop","arcs",arcId,"loops",loopId,"turns",turnId,"runs",run.runId,"result.json");
  const original = readFileSync(path,"utf8");
  chmodSync(path,0o600); writeFileSync(path, original.replace(/"assignmentSha256": "[a-f0-9]+"/u,'"assignmentSha256": "' + "0".repeat(64) + '"'));
  assert.throws(()=>readRoadmap(root),/inconsistent native history/u);
});
