import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { Ajv2020 } from "ajv/dist/2020.js";
import { visit } from "jsonc-parser";

export type ArcKey = { readonly arcId: string };
export type LoopKey = ArcKey & { readonly loopId: string };
export type TurnKey = LoopKey & { readonly turnId: string };
export type RunKey = TurnKey & { readonly runId: string };
type Versioned = { readonly schemaVersion: 2 };
export type Arc = ArcKey & Versioned & { readonly idealState: string };
export type Loop = LoopKey &
  Versioned & { readonly question: string; readonly arcSha256: string };
export type Check = { readonly id: string; readonly criterion: string };
export type Proposal = TurnKey &
  Versioned & {
    readonly lessonRefs?: readonly string[];
    readonly goal: string;
    readonly observation: string;
    readonly hypothesis: string;
    readonly alternative: string;
    readonly intervention: string;
    readonly falsifier: string;
    readonly checks: readonly Check[];
  };
export type Plan = Proposal & { readonly loopSha256: string };
export type Instrument = { readonly sourceSha256: string; readonly gitRevision?: string };
export type Assignment = RunKey &
  Versioned & {
    readonly instrument?: Instrument;
    readonly target: string;
    readonly revision: string;
    readonly planSha256: string;
    readonly checks: readonly Check[];
  };
export type Observation = { readonly id: string } & (
  | {
      readonly outcome: "PASS" | "FAIL" | "INCONCLUSIVE";
      readonly observed: string;
      readonly evidence: string;
    }
  | { readonly outcome: "BLOCKED" | "NOT_RUN"; readonly reason: string }
);
export type Observations = RunKey &
  Versioned & {
    readonly assignmentSha256: string;
    readonly checks: readonly Observation[];
  };
export type Result = RunKey &
  Versioned & {
    readonly assignmentSha256: string;
    readonly observationsSha256: string;
    readonly status: "SATISFIED" | "INCOMPLETE" | "FAILED";
    readonly counts: Record<Observation["outcome"], number>;
    readonly failedIds: readonly string[];
    readonly unresolvedIds: readonly string[];
  };
export type LessonSource =
  | (RunKey & { readonly kind: "run"; readonly resultSha256: string })
  | { readonly kind: "reference"; readonly ref: string };
export type Lesson = {
  readonly schemaVersion: 3;
  readonly lessonId: string;
  readonly statement: string;
  readonly appliesWhen: string;
  readonly reconsiderWhen: string;
  readonly source: LessonSource;
};
export type Archive = {
  readonly schemaVersion: 3;
  readonly lessonId: string;
  readonly lessonSha256: string;
  readonly reason: string;
};
export type Decision = RunKey &
  Versioned & {
    readonly decisionId: string;
    readonly resultSha256: string;
    readonly decision: string;
    readonly reason: string;
  };
export type ArcCriterion = { readonly id: string; readonly criterion: string };
export type ArcCriteria = {
  readonly schemaVersion: 3; readonly arcId: string;
  readonly criteria:
    | { readonly kind: "declared"; readonly items: readonly ArcCriterion[] }
    | { readonly kind: "turn"; readonly loopId: string; readonly turnId: string; readonly planSha256: string;
        readonly bindings: readonly { readonly id: string; readonly checkId: string }[] };
};
export type ArcEvidence = RunKey & { readonly criterionId: string; readonly checkId: string; readonly resultSha256: string };
export type ArcAssessment = {
  readonly schemaVersion: 3; readonly arcId: string; readonly decisionId: string;
  readonly verdict: "open" | "not_reached" | "reached";
  readonly summary: string; readonly evidence: readonly ArcEvidence[];
};
export type Records = {
  decision: Decision;
  arc: Arc;
  loop: Loop;
  proposal: Proposal;
  plan: Plan;
  assignment: Assignment;
  observations: Observations;
  result: Result;
  lesson: Lesson;
  archive: Archive;
  arcCriteria: ArcCriteria;
  arcAssessment: ArcAssessment;
};
export type Artifact = Exclude<keyof Records, "proposal">;
export type IdKind = "arc" | "loop" | "turn" | "run" | "lesson" | "decision";
const schema = JSON.parse(
  readFileSync(
    new URL("./records.schema.json", import.meta.url),
    "utf8",
  ),
);
/** Return a standalone public record definition for transport schema derivation. */
export function recordSchema(kind: keyof Records) {
  return { $schema: schema.$schema, $defs: schema.$defs, ...schema.$defs[kind] };
}
const validator = new Ajv2020({ strict: true }).addSchema(schema);
const rule = (name: string) => {
  const predicate = validator.getSchema(schema.$id + "#/$defs/" + name);
  if (!predicate) throw Error("MISSING_SCHEMA:" + name);
  return predicate;
};
export function checkId(kind: IdKind, value: string) {
  if (!rule(kind + "Id")(value)) throw Error("INVALID_ID:" + kind);
  return value;
}
export function validate<K extends keyof Records>(
  kind: K,
  value: unknown,
): Records[K] {
  const check = rule(kind);
  if (!check(value))
    throw Error(
      "INVALID_" +
        kind.toUpperCase() +
        ": " +
        validator.errorsText(check.errors),
    );
  return value as Records[K];
}
export function bytes(value: unknown): string {
  return (
    JSON.stringify(
      value,
      (_, v) =>
        v && typeof v === "object" && !Array.isArray(v)
          ? Object.fromEntries(
              Object.keys(v)
                .sort()
                .map((k) => [k, v[k]]),
            )
          : v,
      2,
    ) + "\n"
  );
}
export const digest = (value: unknown) =>
  createHash("sha256").update(bytes(value)).digest("hex");
export function parse(raw: Uint8Array): unknown {
  const text = new TextDecoder("utf-8", {
    fatal: true,
    ignoreBOM: true,
  }).decode(raw);
  const keys: Set<string>[] = [];
  visit(
    text,
    {
      onObjectBegin() {
        keys.push(new Set());
      },
      onObjectProperty(name) {
        const current = keys[keys.length - 1];
        if (current.has(name)) throw Error("DUPLICATE_KEY");
        current.add(name);
      },
      onObjectEnd() {
        keys.pop();
      },
      onError() {
        throw Error("INVALID_JSON");
      },
    },
    { disallowComments: true },
  );
  return JSON.parse(text);
}
