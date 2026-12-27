import { Schema } from "effect";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, join, normalize, resolve, sep } from "node:path";
import { failureCode } from "../failure/index.ts";
import type { createMemory } from "../memory/index.ts";
import type { createProvenance } from "../provenance/index.ts";
import type { createVision } from "../vision/index.ts";

const Nonblank = Schema.String.check(Schema.isPattern(/\S/u));
const LessonId = Schema.String.check(Schema.isPattern(/^lesson-[0-9]{6}$/u));
const VisionIsc = Schema.String.check(Schema.isPattern(/^ISC-[1-9][0-9]*$/u));
const FileReference = Schema.Struct({ title: Nonblank, path: Nonblank });
const DecisionReference = Schema.Struct({
  title: Nonblank, decision: Nonblank, need: Schema.optionalKey(VisionIsc),
});
const LessonReference = Schema.Struct({ title: Nonblank, lesson: LessonId });
const ReferenceSchema = Schema.Union([FileReference, DecisionReference, LessonReference], { mode: "oneOf" });
const ManifestSchema = Schema.Struct({
  schemaVersion: Schema.Literal(1),
  arcs: Schema.Record(Schema.String, Schema.Array(ReferenceSchema)),
});
const decodeManifest = Schema.decodeUnknownSync(ManifestSchema, { onExcessProperty: "error" });
const manifestFile = "arc-loop.research.json";

export type ArcResearchPorts = {
  readonly decision: ReturnType<typeof createVision>["decision"];
  readonly need: ReturnType<typeof createProvenance>["isc"];
  readonly lesson: ReturnType<typeof createMemory>["show"];
};
type Decision = ReturnType<ArcResearchPorts["decision"]>;
type Need = ReturnType<ArcResearchPorts["need"]>;
type Lesson = ReturnType<ArcResearchPorts["lesson"]>;
type Manifest = typeof ManifestSchema.Type;
type Reference = typeof ReferenceSchema.Type;

function failureOf(error: unknown) {
  return failureCode(error, "READ_FAILED");
}

function fileReference(projectDir: string, root: string, title: string, path: string) {
  const normalized = normalize(path);
  const unsafe = isAbsolute(path) || /^[A-Za-z]:[\\/]/u.test(path) ||
    path.split(/[\\/]/u).includes("..") || path.includes("\0");
  if (unsafe) return { kind: "file" as const, title, path: normalized, status: "invalid" as const, code: "OUTSIDE_PROJECT" };
  const target = resolve(root, path);
  if (target !== root && !target.startsWith(root + sep))
    return { kind: "file" as const, title, path: normalized, status: "invalid" as const, code: "OUTSIDE_PROJECT" };
  try {
    const stat = lstatSync(target);
    if (!stat.isFile()) return { kind: "file" as const, title, path: normalized, status: "invalid" as const, code: "NOT_FILE" };
    const real = realpathSync(target);
    if (real !== root && !real.startsWith(root + sep))
      return { kind: "file" as const, title, path: normalized, status: "invalid" as const, code: "OUTSIDE_PROJECT" };
    return { kind: "file" as const, title, path: normalized, status: "ready" as const, exists: true };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT")
      return { kind: "file" as const, title, path: normalized, status: "missing" as const, exists: false, code: "FILE_NOT_FOUND" };
    return { kind: "file" as const, title, path: normalized, status: "invalid" as const, code: failureOf(error) };
  }
}

function needView(need: Need) {
  const criterion = need.current.criterion;
  const archived = criterion.archive !== undefined;
  const confirmed = criterion.verification !== undefined;
  const status = archived ? "archived" as const : confirmed ? "confirmed" as const : "unconfirmed" as const;
  const missing = archived
    ? `Критерий ${need.isc} архивирован в ${need.current.version}: ${criterion.archive!.reason}.`
    : confirmed ? null
      : `Глобальное подтверждение критерия ${need.isc} не записано` +
        (need.contributions.length
          ? `; заявленные вклады: ${need.contributions.map(c => c.arcId).join(", ")}. Локальный вывод не переносится в глобальное подтверждение.`
          : "; заявленных вкладов арок нет.");
  return {
    visionCriterionId: need.isc,
    status,
    first: { version: need.first.version, sha256: need.first.sha256 },
    current: { version: need.current.version, sha256: need.current.sha256, criterion },
    confirmation: need.confirmation,
    missing,
    contributions: need.contributions.map(c => ({
      arcId: c.arcId, localCriterionId: c.localCriterionId,
      originalVision: c.originalVision, position: c.position, reversePath: c.reversePath,
    })),
    lineage: need.source,
  };
}

function resolveReference(projectDir: string, root: string, ports: ArcResearchPorts, entry: Reference) {
  if ("path" in entry) return fileReference(projectDir, root, entry.title, entry.path);
  if ("lesson" in entry) {
    try {
      const lesson: Lesson = ports.lesson(entry.lesson);
      return { kind: "lesson" as const, title: entry.title, lessonId: entry.lesson, status: "ready" as const, lesson };
    } catch (error) {
      return { kind: "lesson" as const, title: entry.title, lessonId: entry.lesson, status: "invalid" as const, code: failureOf(error) };
    }
  }
  let decision: Decision;
  try {
    decision = ports.decision(entry.decision);
  } catch (error) {
    return { kind: "decision" as const, title: entry.title, address: entry.decision,
      status: "invalid" as const, code: failureOf(error) };
  }
  if (entry.need === undefined)
    return { kind: "decision" as const, title: entry.title, address: entry.decision,
      status: "ready" as const, decision };
  try {
    const need = needView(ports.need(entry.need));
    return { kind: "decision" as const, title: entry.title, address: entry.decision,
      status: "ready" as const, decision, need };
  } catch (error) {
    return { kind: "decision" as const, title: entry.title, address: entry.decision,
      status: "ready" as const, decision,
      need: { visionCriterionId: entry.need, status: "invalid" as const, code: failureOf(error) } };
  }
}

function readManifest(projectDir: string): { status: "absent" } | { status: "error"; code: string } | { status: "ready"; manifest: Manifest } {
  const file = join(projectDir, manifestFile);
  let raw: string;
  try {
    if (!lstatSync(file).isFile()) return { status: "error", code: "INVALID_PROJECT_RESEARCH_FILE" };
    raw = readFileSync(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { status: "absent" };
    return { status: "error", code: failureOf(error) };
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    const manifest = decodeManifest(parsed);
    for (const arcId of Object.keys(manifest.arcs))
      if (!/^arc-[0-9]{6}$/u.test(arcId))
        return { status: "error", code: "INVALID_PROJECT_RESEARCH_FILE" };
    return { status: "ready", manifest };
  } catch {
    return { status: "error", code: "INVALID_PROJECT_RESEARCH_FILE" };
  }
}

// Project-owned research pointers for one arc. Reading this file never writes,
// executes a handler, opens a referenced document or treats a link as reading.
export function createArcResearch(projectDir: string, ports: ArcResearchPorts) {
  function forArc(arcId: string) {
    const root = realpathSync(projectDir);
    const read = readManifest(projectDir);
    if (read.status === "absent")
      return { arcId, status: "absent" as const, source: manifestFile, items: [] };
    if (read.status === "error")
      return { arcId, status: "error" as const, source: manifestFile, code: read.code, items: [] };
    const entries = read.manifest.arcs[arcId];
    if (!entries || !entries.length)
      return { arcId, status: "empty" as const, source: manifestFile, items: [] };
    const items = entries.map(entry => resolveReference(projectDir, root, ports, entry));
    return { arcId, status: "ready" as const, source: manifestFile, items,
      reading: "Project-owned references. A ready pointer means the target resolves; it is not proof that anyone read or applied it. Open the primary source and judge accepted decisions separately from proposals." };
  }
  return { forArc };
}
export type ArcResearch = ReturnType<typeof createArcResearch>;
