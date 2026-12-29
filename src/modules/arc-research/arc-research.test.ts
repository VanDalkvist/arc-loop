import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createArcResearch } from "./index.ts";

const manifest = (arcs: Record<string, unknown[]>) =>
  JSON.stringify({ schemaVersion: 1, arcs }, null, 2) + "\n";

function fixture(t: { after: (fn: () => void) => void }) {
  const dir = mkdtempSync(join(tmpdir(), "arc-research-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const failure = (code: string) => Object.assign(new Error(code), { code });
const ports = {
  decision: (address: string) => {
    if (address === "vision-000001/decisions/0") return {
      address, version: "vision-000001", versionSha256: "a".repeat(64), index: 0,
      text: "accepted decision", canonical: address, firstVersion: "vision-000001",
      firstVersionSha256: "a".repeat(64), introducedAfter: null,
      source: { cli: "arc-loop vision show --decision " + address, mcp: { name: "vision_show", arguments: { decision: address } } },
    } as never;
    throw failure("UNKNOWN_VISION_DECISION");
  },
  need: (isc: string) => {
    if (isc === "ISC-1") return {
      isc, first: { version: "vision-000001", sha256: "a".repeat(64), criterion: {} },
      current: { version: "vision-000002", sha256: "b".repeat(64),
        criterion: { id: isc, criterion: "current", probe: {}, verification: undefined } },
      confirmation: { recorded: false, verification: null, source: null },
      provenance: { motive: null, author: null, globalConfirmation: null },
      contributions: [{ arcId: "arc-000001", localCriterionId: "ISC-1", originalVision: { version: "vision-000001", sha256: "a".repeat(64) },
        position: { verdict: "reached", decisionId: "decision-000001", summary: "local" }, reversePath: { cli: "arc-loop arc show arc-000001", mcp: { name: "arc_show", arguments: { arc: "arc-000001" } } } }],
      source: { cli: "arc-loop vision show --isc ISC-1", mcp: { name: "vision_show", arguments: { isc: "ISC-1" } } },
    } as never;
    throw failure("UNKNOWN_VISION_ISC");
  },
  lesson: (id: string) => {
    if (id === "lesson-000001") return {
      schemaVersion: 3, lessonId: id, statement: "statement", appliesWhen: "when",
      reconsiderWhen: "later", source: { kind: "reference", ref: "fixture:lesson" }, archived: false,
    } as never;
    throw failure("ENOENT");
  },
};

test("project research pointers resolve files, decisions, needs and lessons without hiding failures", t => {
  const dir = fixture(t);
  mkdirSync(join(dir, "docs"));
  writeFileSync(join(dir, "docs", "research.md"), "# primary\n");
  mkdirSync(join(dir, "docs", "folder"));
  writeFileSync(join(dir, "arc-loop.research.json"), manifest({ "arc-000001": [
    { title: "Ready document", path: "docs/research.md" },
    { title: "Missing document", path: "docs/missing.md" },
    { title: "Directory is not a document", path: "docs/folder" },
    { title: "Escape", path: "../outside.md" },
    { title: "Decision only", decision: "vision-000001/decisions/0" },
    { title: "Decision with gap", decision: "vision-000001/decisions/0", need: "ISC-1" },
    { title: "Decision with unknown need", decision: "vision-000001/decisions/0", need: "ISC-2" },
    { title: "Unknown decision", decision: "vision-000001/decisions/1" },
    { title: "Lesson", lesson: "lesson-000001" },
    { title: "Missing lesson", lesson: "lesson-000002" },
  ], "arc-000002": [] }));
  const before = readFileSync(join(dir, "arc-loop.research.json"));
  const research = createArcResearch(dir, ports);
  const result = research.forArc("arc-000001");
  assert.equal(result.status, "ready");
  assert.equal(result.source, "arc-loop.research.json");
  assert.match(result.reading ?? "", /not proof that anyone read/i);
  const [ready, missing, directory, escape, decisionOnly, need, unknownNeed, unknownDecision, lesson, missingLesson] =
    result.items as any[];
  assert.deepEqual([ready.kind, ready.status, ready.path], ["file", "ready", "docs/research.md"]);
  assert.deepEqual([missing.kind, missing.status, missing.code], ["file", "missing", "FILE_NOT_FOUND"]);
  assert.deepEqual([directory.kind, directory.status, directory.code], ["file", "invalid", "NOT_FILE"]);
  assert.deepEqual([escape.kind, escape.status, escape.code], ["file", "invalid", "OUTSIDE_PROJECT"]);
  assert.equal(decisionOnly.kind, "decision");
  assert.equal(decisionOnly.status, "ready");
  assert.equal("need" in decisionOnly, false);
  assert.equal(need.kind, "decision");
  assert.equal(need.status, "ready");
  assert.equal(need.kind === "decision" && need.need ? need.need.status : "", "unconfirmed");
  assert.match(need.kind === "decision" && need.need ? need.need.missing ?? "" : "", /Глобальное подтверждение.*не записано/);
  assert.deepEqual(need.kind === "decision" && need.need ? need.need.contributions.map((c: {arcId: string}) => c.arcId) : [], ["arc-000001"]);
  assert.equal(unknownNeed.status, "ready");
  assert.deepEqual(unknownNeed.kind === "decision" && unknownNeed.need, { visionCriterionId: "ISC-2", status: "invalid", code: "UNKNOWN_VISION_ISC" });
  assert.deepEqual([unknownDecision.status, unknownDecision.code], ["invalid", "UNKNOWN_VISION_DECISION"]);
  assert.equal(lesson.kind, "lesson");
  assert.equal(lesson.status, "ready");
  assert.equal(lesson.kind === "lesson" ? lesson.lesson.statement : "", "statement");
  assert.deepEqual([missingLesson.status, missingLesson.code], ["invalid", "ENOENT"]);
  assert.deepEqual(readFileSync(join(dir, "arc-loop.research.json")), before);
  assert.deepEqual(research.forArc("arc-000002"), { arcId: "arc-000002", status: "empty", source: "arc-loop.research.json", items: [] });
  assert.deepEqual(research.forArc("arc-000003"), { arcId: "arc-000003", status: "empty", source: "arc-loop.research.json", items: [] });
});

test("absent or malformed project research manifests are explicit read-only states", t => {
  const dir = fixture(t);
  const research = createArcResearch(dir, ports);
  assert.deepEqual(research.forArc("arc-000001"), { arcId: "arc-000001", status: "absent", source: "arc-loop.research.json", items: [] });
  const bad = [
    "{not json",
    JSON.stringify({ schemaVersion: 2, arcs: {} }),
    manifest({ "not-an-arc": [] }),
    JSON.stringify({ schemaVersion: 1, arcs: { "arc-000001": [{ title: "x", path: "a", extra: true }] } }),
    JSON.stringify({ schemaVersion: 1, arcs: { "arc-000001": [{ title: "x" }] } }),
    JSON.stringify({ schemaVersion: 1, arcs: { "arc-000001": [{ title: "x", lesson: "bad" }] } }),
  ];
  for (const body of bad) {
    writeFileSync(join(dir, "arc-loop.research.json"), body);
    const before = readFileSync(join(dir, "arc-loop.research.json"));
    assert.deepEqual(research.forArc("arc-000001"),
      { arcId: "arc-000001", status: "error", source: "arc-loop.research.json", code: "INVALID_PROJECT_RESEARCH_FILE", items: [] });
    assert.deepEqual(readFileSync(join(dir, "arc-loop.research.json")), before);
  }
});

test("research manifest JSON parsing keeps the last duplicate key like JSON.parse without rewriting the file", t => {
  const dir = fixture(t);
  mkdirSync(join(dir, "docs"));
  writeFileSync(join(dir, "docs", "primary.md"), "# primary\n");
  const body = '{"schemaVersion":1,"arcs":{"arc-000001":[{"title":"First","path":"docs/missing.md"}],"arc-000001":[{"title":"Last","path":"docs/primary.md"}]}}';
  writeFileSync(join(dir, "arc-loop.research.json"), body);
  const research = createArcResearch(dir, ports);
  const result = research.forArc("arc-000001");
  assert.equal(result.status, "ready");
  assert.equal(result.items.length, 1);
  assert.equal((result.items[0] as any).title, "Last");
  assert.equal((result.items[0] as any).status, "ready");
  assert.equal(readFileSync(join(dir, "arc-loop.research.json"), "utf8"), body);
});
