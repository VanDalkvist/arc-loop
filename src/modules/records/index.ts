import { createHash } from "node:crypto";
import { Schema } from "effect";
import { visit } from "jsonc-parser";
import { idSchemas, recordSchemas, type Records, type IdKind, portableRecordSchema } from "./schema.ts";

export type {
  ArcKey, LoopKey, TurnKey, RunKey, Arc, Loop, Check, Proposal, Plan,
  Instrument, Assignment, Observation, Observations, Result, LessonSource, Lesson,
  Archive, Decision, ArcCriterion, ArcCriteria, ArcEvidence, ArcAssessment, CriterionReview, Records,
  Artifact, IdKind,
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
    throw Error("INVALID_ID:" + kind);
  return value;
}
export function validate<K extends keyof Records>(kind: K, value: unknown): Records[K] {
  const definition: Schema.Decoder<Records[K]> = definitions[kind];
  const checked = Schema.decodeUnknownResult(definition, strict)(value);
  if (checked._tag === "Failure")
    throw Error("INVALID_" + kind.toUpperCase() + ": " + checked.failure.message);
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
