import { createHash } from "node:crypto";
import { Schema } from "effect";
import { fail } from "../failure/index.ts";
import { visit } from "jsonc-parser";
import { idSchemas, recordSchemas, type Records, type IdKind, type MeasurementSelection, portableRecordSchema } from "./schema.ts";

export { lessonMoments } from "./schema.ts";
export type {
  ArcKey, LoopKey, TurnKey, RunKey, Arc, Loop, Check, MeasurementSelection, Proposal, Plan,
  Instrument, Assignment, Observation, Observations, Result, LessonSource, LessonMoment, Lesson,
  Archive, Decision, ArcCriterion, ArcCriteria, ArcEvidence, ArcAssessment, CriterionReview, Records,
  Artifact, IdKind, ArcVisionBinding, VisionContinuation,
} from "./schema.ts";

const strict = { onExcessProperty: "error" } as const;
const schema = portableRecordSchema();
const definitions: { [K in keyof Records]: Schema.Codec<Records[K], Records[K]> } = recordSchemas;

/** Return the public record definition derived from the canonical Effect schema. */
export function recordSchema(kind: keyof Records | "arcCriteriaItems" | "arcVisionBinding") {
  return { $schema: schema.$schema, $defs: schema.$defs, ...schema.$defs[kind] };
}

export function checkId(kind: IdKind, value: string) {
  if (Schema.decodeUnknownResult(idSchemas[kind], strict)(value)._tag === "Failure")
    fail("INVALID_ID", "INVALID_ID:" + kind);
  return value;
}
export function validate<K extends keyof Records>(kind: K, value: unknown): Records[K] {
  const definition: Schema.Decoder<Records[K]> = definitions[kind];
  const checked = Schema.decodeUnknownResult(definition, strict)(value);
  if (checked._tag === "Failure") {
    const code = "INVALID_" + kind.toUpperCase();
    fail(code, code + ": " + checked.failure.message);
  }
  return checked.success;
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
/** The already-declared contract identity, not a new provider key. */
export const measurementAddress = (selection: MeasurementSelection) =>
  [selection.tool.package,selection.tool.id,selection.fingerprint].join(":");
/** Project a declared computational measurement into its domain identity. */
export function measurementIdentity(binding:{id:string;package:string;role:string;execution:string;measurement?:{contract:string;fingerprint:string}}):MeasurementSelection|undefined {
  const m=binding.measurement;
  return binding.role==='sensor'&&binding.execution==='computational'&&m ?
    {tool:{id:binding.id,package:binding.package},contract:m.contract,fingerprint:m.fingerprint}:undefined;
}
export function matchesMeasurementSelection(selection:MeasurementSelection, receipt:{tool:{id:string;package:string};mapping:string;contractSha256?:string}) {
  return selection.tool.id===receipt.tool.id&&selection.tool.package===receipt.tool.package&&selection.contract===receipt.mapping&&selection.fingerprint===receipt.contractSha256;
}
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
        if (current.has(name)) fail("DUPLICATE_KEY");
        current.add(name);
      },
      onObjectEnd() {
        keys.pop();
      },
      onError() {
        fail("INVALID_JSON");
      },
    },
    { disallowComments: true },
  );
  return JSON.parse(text);
}
