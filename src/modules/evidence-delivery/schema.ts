import { Schema as S } from "effect";
const digest = S.String.check(S.isPattern(/^[a-f0-9]{64}$/u));
const text = S.String.check(S.isPattern(/\S/u));
export const Measurement = S.Struct({
  assignmentSha256: digest,
  checkId: S.String.check(S.isPattern(/^check-[0-9]{4}$/u)),
  target: text,
  revision: text,
  mapping: text,
  contractSha256: S.optionalKey(digest),
  tool: S.Struct({
    id: text, package: text,
    version: text, revision: digest,
    role: S.Literal("sensor"), execution: S.Literal("computational"),
  }),
  before: digest,
  after: S.NullOr(digest),
  response: S.Json,
});
export type Measurement = typeof Measurement.Type;
export const decodeMeasurement = S.decodeUnknownSync(Measurement, { onExcessProperty: "error" });
