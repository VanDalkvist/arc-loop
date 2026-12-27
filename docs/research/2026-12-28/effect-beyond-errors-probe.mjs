import { Schema as S, JsonSchema, SchemaRepresentation, Path, SemVer, Effect, Cache, Result } from "effect";
import { Jsonc } from "effect/encoding";
import { z } from "incur";
import * as NodePath from "node:path";
import { mkdtempSync, mkdirSync, symlinkSync, writeFileSync, rmSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compileToolInputSchema } from "../../../src/modules/tool-sdk/input-schema.ts";
import { parse as parseRecord, bytes } from "../../../src/modules/records/index.ts";
import { createReviews } from "../../../src/modules/review/index.ts";

const out = {};

// 1. Installed Effect canonical JSON codec does not sort object keys and is not a
// canonical byte serializer for the record protocol.
const StructBA = S.Struct({ b: S.Number, a: S.Number });
const encodeStruct = S.encodeSync(S.toCodecJson(StructBA));
const encodeUnknown = S.encodeSync(S.toCodecJson(S.Unknown));
out.canonicalJson = {
  schemaStructEncoded: JSON.stringify(encodeStruct({ b: 1, a: 2 })),
  schemaUnknownEncoded: JSON.stringify(encodeUnknown({ b: 1, a: 2 })),
  plainJsonObjectsDiffer: JSON.stringify({ b: 1, a: 2 }) !== JSON.stringify({ a: 2, b: 1 }),
  recordBytesSorted: bytes({ b: 1, a: 2 }),
  recordBytesEqualForDifferentInsertionOrder: bytes({ b: 1, a: 2 }) === bytes({ a: 2, b: 1 }),
};

// 2. JSON parsing: Effect parsers accept duplicate object keys silently.
const duplicate = '{"a":1,"a":2}';
const fromJsonStringFailure = SchemaFromJsonString(duplicate);
function SchemaFromJsonString(text) {
  return S.decodeUnknownResult(S.UnknownFromJsonString)(text);
}
let recordParseDuplicate;
try { parseRecord(Buffer.from(duplicate)); recordParseDuplicate = "ACCEPTED"; }
catch (error) { recordParseDuplicate = error?.code ?? "FAILED"; }
out.duplicateKeys = {
  schemaUnknownFromJsonString: fromJsonStringFailure._tag === "Success"
    ? { accepted: true, value: fromJsonStringFailure.success } : { accepted: false },
  effectEncodingJsonc: (() => { const r = Jsonc.parse(duplicate); return r._tag === "Success" ? { accepted: true, value: r.success } : { accepted: false }; })(),
  recordParse: recordParseDuplicate,
};

// 3. SemVer parser vs current project-tools PackageVersion regex.
const versionRegex = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u;
const versions = [
  "1.2.3", "1.2.3-alpha.1", "1.2.3+build.5", "1.2.3-rc.1+build.5",
  "v1.2.3", "01.2.3", "1.2.3-01", "1.2.3-..", "1.2.3-.", "1.2.3+.",
  "1.2.3+..", "1.2.3-", "1.2.3+05", "1.2.3-a..b", "1.2.3+a_b", "1.0.0-0A.is.legal",
];
out.semver = versions.map(v => ({
  version: v, currentRegexAccepts: versionRegex.test(v), effectSemVerAccepts: Result.isSuccess(SemVer.parse(v)),
}));

// 4. Native JsonSchema importer leniency vs the portable schema profile.
function nativeImport(raw) {
  try {
    const document = JsonSchema.fromSchemaDraft2020_12(raw);
    const representation = SchemaRepresentation.fromJsonSchemaDocument(document, { patterns: "apply" });
    const decode = S.decodeUnknownResult(S.make(representation.ast), { onExcessProperty: "error" });
    return { accepted: true, decodeEmpty: decode({})._tag === "Success", decodeA1: decode({ a: 1 })._tag === "Success" };
  } catch (error) {
    return { accepted: false, error: String(error?.message ?? error).slice(0, 120) };
  }
}
const schemaCases = {
  minProperties: { type: "object", properties: { a: { type: "string" } }, minProperties: 2 },
  unknownKeyword: { type: "object", properties: { a: { type: "string" } }, xCustom: true },
  formatEmailIgnored: { type: "object", properties: { a: { type: "string", format: "email" } }, required: ["a"] },
  invalidTypeCompilesToAny: { type: "object", properties: { a: { type: "funky" } } },
  invalidPattern: { type: "object", properties: { a: { type: "string", pattern: "(" } }, required: ["a"] },
  requiredWithoutProperties: { type: "object", required: ["x"] },
  invalidAdditionalProperties: { type: "object", additionalProperties: "no" },
  typeArrayNotNull: { type: ["object", "null"] },
  booleanSchema: true,
};
out.jsonSchemaProfile = {};
for (const [name, raw] of Object.entries(schemaCases)) {
  let profile;
  try {
    const validate = compileToolInputSchema(raw);
    profile = { accepted: true, empty: validate({}), one: validate({ a: 1 }) };
  } catch (error) {
    profile = { accepted: false, code: error?.code };
  }
  out.jsonSchemaProfile[name] = { native: nativeImport(raw), portableProfile: profile };
}

// 5. Effect Path.resolveWithin is lexical and does not follow symlinks.
const temp = mkdtempSync(join(tmpdir(), "effect-beyond-errors-"));
try {
  mkdirSync(join(temp, "root"));
  writeFileSync(join(temp, "outside.txt"), "outside");
  symlinkSync(join(temp, "outside.txt"), join(temp, "root", "escape.txt"));
  const path = Path.make(NodePath);
  const root = join(temp, "root");
  const symlinkTarget = realpathSync(join(root, "escape.txt"));
  const realRoot = realpathSync(root);
  out.path = {
    relativeWithin: path.resolveWithin(root, "inside.txt")._tag === "Some",
    parentRejected: path.resolveWithin(root, "../outside.txt")._tag === "None",
    absoluteRejected: path.resolveWithin(root, join(temp, "outside.txt"))._tag === "None",
    symlinkLexicallyWithin: path.resolveWithin(root, "escape.txt")._tag === "Some",
    symlinkRealpathInsideRoot: symlinkTarget === realRoot || symlinkTarget.startsWith(realRoot + NodePath.sep),
  };
} finally { rmSync(temp, { recursive: true, force: true }); }

// 6. Effect Cache stores failed lookups; the current sync module cache does not.
let lookups = 0;
out.cacheFailureCaching = await Effect.runPromise(Effect.gen(function* () {
  const cache = yield* Cache.make({
    capacity: 4,
    lookup: (key) => Effect.suspend(() => { lookups++; return Effect.fail(new Error("boom " + key)); }),
  });
  const first = yield* Effect.result(Cache.get(cache, "k"));
  const second = yield* Effect.result(Cache.get(cache, "k"));
  return { firstFailed: Result.isFailure(first), secondFailed: Result.isFailure(second), lookups };
}));

// 7. vision review input: current hand-written decode vs an Effect Schema prototype.
// Only the shape and outcome-specific fields are represented here; domain checks
// (assessment, positive evidence, base Vision/pin, idempotency) remain outside.
const Nonblank = S.String.check(S.isPattern(/\S/u));
const baseFields = {
  schemaVersion: S.optionalKey(S.Literal(1)),
  decisionId: S.optionalKey(S.String.check(S.isPattern(/^decision-[0-9]{6}$/u))),
  visionCriterionId: S.String.check(S.isPattern(/^ISC-[1-9][0-9]*$/u)),
  base: S.Struct({
    version: S.String.check(S.isPattern(/^vision-[0-9]{6}$/u)),
    sha256: S.String.check(S.isPattern(/^[a-f0-9]{64}$/u)),
  }),
  reason: Nonblank,
};
const ReviewInput = S.Union([
  S.Struct({ ...baseFields, outcome: S.Literal("confirm"), verification: Nonblank }),
  S.Struct({ ...baseFields, outcome: S.Literal("revoke") }),
  S.Struct({ ...baseFields, outcome: S.Literal("retain") }),
  S.Struct({ ...baseFields, outcome: S.Literal("open"), missing: Nonblank, continuation: Nonblank }),
  S.Struct({ ...baseFields, outcome: S.Literal("authority"), question: Nonblank }),
]);
const decodeReview = S.decodeUnknownResult(ReviewInput, { onExcessProperty: "error" });
const SENTINEL = "REACHED_AFTER_DECODE";
const stub = new Proxy({}, { get() { return () => { throw Object.assign(new Error(SENTINEL), { code: "REACHED_AFTER_DECODE" }); }; } });
const reviews = createReviews(stub, stub, stub, stub);
function currentDecision(value) {
  try { reviews.review("arc-000001", value); return "ACCEPTED"; }
  catch (error) { return error?.code === "REACHED_AFTER_DECODE" ? "ACCEPTED" : String(error?.code ?? error); }
}
const goodBase = { version: "vision-000001", sha256: "a".repeat(64) };
const reviewCases = [
  ["confirm-valid", { visionCriterionId: "ISC-1", base: goodBase, outcome: "confirm", reason: "ok", verification: "done" }],
  ["confirm-missing-verification", { visionCriterionId: "ISC-1", base: goodBase, outcome: "confirm", reason: "ok" }],
  ["confirm-extra-question", { visionCriterionId: "ISC-1", base: goodBase, outcome: "confirm", reason: "ok", verification: "done", question: "x" }],
  ["revoke-valid", { visionCriterionId: "ISC-1", base: goodBase, outcome: "revoke", reason: "ok" }],
  ["revoke-extra-verification", { visionCriterionId: "ISC-1", base: goodBase, outcome: "revoke", reason: "ok", verification: "x" }],
  ["open-valid", { visionCriterionId: "ISC-1", base: goodBase, outcome: "open", reason: "ok", missing: "m", continuation: "c" }],
  ["open-missing-continuation", { visionCriterionId: "ISC-1", base: goodBase, outcome: "open", reason: "ok", missing: "m" }],
  ["authority-valid", { visionCriterionId: "ISC-1", base: goodBase, outcome: "authority", reason: "ok", question: "q?" }],
  ["authority-missing-question", { visionCriterionId: "ISC-1", base: goodBase, outcome: "authority", reason: "ok" }],
  ["unknown-field", { visionCriterionId: "ISC-1", base: goodBase, outcome: "revoke", reason: "ok", extra: 1 }],
  ["unknown-base-field", { visionCriterionId: "ISC-1", base: { ...goodBase, extra: 1 }, outcome: "revoke", reason: "ok" }],
  ["invalid-base-sha", { visionCriterionId: "ISC-1", base: { ...goodBase, sha256: "zz" }, outcome: "revoke", reason: "ok" }],
  ["invalid-isc", { visionCriterionId: "ISC-0", base: goodBase, outcome: "revoke", reason: "ok" }],
  ["invalid-schema-version", { schemaVersion: 2, visionCriterionId: "ISC-1", base: goodBase, outcome: "revoke", reason: "ok" }],
  ["invalid-outcome", { visionCriterionId: "ISC-1", base: goodBase, outcome: "maybe", reason: "ok" }],
  ["non-object", "nope"],
  ["blank-reason", { visionCriterionId: "ISC-1", base: goodBase, outcome: "revoke", reason: "  " }],
  ["schema-version-valid", { schemaVersion: 1, visionCriterionId: "ISC-1", base: goodBase, outcome: "revoke", reason: "ok" }],
  ["decision-id-valid", { decisionId: "decision-000001", visionCriterionId: "ISC-1", base: goodBase, outcome: "revoke", reason: "ok" }],
  ["invalid-decision-id", { decisionId: "decision-1", visionCriterionId: "ISC-1", base: goodBase, outcome: "revoke", reason: "ok" }],
];
const reviewMatrix = reviewCases.map(([name, value]) => {
  const before = currentDecision(value);
  const schema = decodeReview(value);
  return {
    name,
    currentAccepted: before === "ACCEPTED",
    currentCode: before === "ACCEPTED" ? null : before,
    schemaAccepted: schema._tag === "Success",
  };
});
const doc = S.toJsonSchemaDocument(ReviewInput, { onExcessProperty: "error" });
const derivedTransportShape = z.fromJSONSchema({ ...doc.schema, $defs: doc.definitions });
const transport = reviewCases.map(([name, value]) => ({ name, accepted: derivedTransportShape.safeParse(value).success }));
out.reviewInput = {
  cases: reviewMatrix,
  acceptanceMatchesOnAllCases: reviewMatrix.every((row, index) =>
    row.currentAccepted === row.schemaAccepted && row.schemaAccepted === transport[index].accepted),
  jsonSchemaRootKeys: Object.keys(doc.schema),
  derivedTransportCases: transport.length,
};
console.log(JSON.stringify(out, null, 2));
