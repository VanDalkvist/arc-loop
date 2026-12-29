import { Result, Schema, type SchemaIssue } from "effect";
import { fail } from "../failure/index.ts";

const reviewText = (code: string) => Schema.String
  .annotate({ message: code })
  .annotateKey({ messageMissingKey: code })
  .check(Schema.isPattern(/\S/u, { message: code }));
const reviewPattern = (code: string, pattern: RegExp) => reviewText(code)
  .check(Schema.isPattern(pattern, { message: code }));
const ReviewBase = Schema.Struct({
  version: reviewPattern("INVALID_REVIEW_BASE_VERSION", /^vision-[0-9]{6}$/u),
  sha256: reviewPattern("INVALID_REVIEW_BASE_SHA256", /^[a-f0-9]{64}$/u),
}).annotate({ message: "INVALID_REVIEW_BASE", messageUnexpectedKey: "UNKNOWN_REVIEW_BASE_FIELD" })
  .annotateKey({ messageMissingKey: "INVALID_REVIEW_BASE" });

export const ReviewInputSchema = Schema.Struct({
  schemaVersion: Schema.optionalKey(Schema.Literal(1)
    .annotate({ message: "INVALID_REVIEW_SCHEMA" })
    .annotateKey({ messageMissingKey: "INVALID_REVIEW_SCHEMA" })),
  decisionId: Schema.optionalKey(reviewPattern("INVALID_REVIEW_DECISION", /^decision-[0-9]{6}$/u)),
  visionCriterionId: Schema.String
    .annotate({ message: "INVALID_REVIEW_VISIONCRITERIONID" })
    .annotateKey({ messageMissingKey: "INVALID_REVIEW_VISIONCRITERIONID" })
    .check(Schema.isPattern(/\S/u, { message: "INVALID_REVIEW_VISIONCRITERIONID" }))
    .check(Schema.isPattern(/^ISC-[1-9][0-9]*$/u, { message: "INVALID_REVIEW_VISION_CRITERION" })),
  base: ReviewBase,
  outcome: Schema.Literals(["confirm", "revoke", "retain", "open", "authority"])
    .annotate({ message: "INVALID_REVIEW_OUTCOME" })
    .annotateKey({ messageMissingKey: "INVALID_REVIEW_OUTCOME" }),
  reason: reviewText("INVALID_REVIEW_REASON"),
  verification: Schema.optionalKey(reviewText("INVALID_REVIEW_VERIFICATION")),
  missing: Schema.optionalKey(reviewText("INVALID_REVIEW_MISSING")),
  continuation: Schema.optionalKey(reviewText("INVALID_REVIEW_CONTINUATION")),
  question: Schema.optionalKey(reviewText("INVALID_REVIEW_QUESTION")),
}).annotate({ message: "INVALID_REVIEW_INPUT", messageUnexpectedKey: "UNKNOWN_REVIEW_FIELD" })
  .check(Schema.makeFilter((value) => {
    const fields = value as Record<string, unknown>;
    const forbidden = (names: readonly string[]) => {
      for (const name of names)
        if (fields[name] !== undefined) return "UNEXPECTED_REVIEW_FIELD:" + name;
      return undefined;
    };
    switch (value.outcome) {
      case "confirm":
        if (!value.verification) return "MISSING_REVIEW_VERIFICATION";
        return forbidden(["missing", "continuation", "question"]);
      case "revoke":
      case "retain":
        return forbidden(["verification", "missing", "continuation", "question"]);
      case "open":
        if (!value.missing || !value.continuation) return "MISSING_REVIEW_GAP";
        return forbidden(["verification", "question"]);
      case "authority":
        if (!value.question) return "MISSING_REVIEW_QUESTION";
        return forbidden(["verification", "missing", "continuation"]);
    }
  }, { message: "INVALID_REVIEW_OUTPUT" }));
export type ReviewInput = typeof ReviewInputSchema.Type;

const decodeReviewInputSchema = Schema.decodeUnknownResult(ReviewInputSchema, { onExcessProperty: "error" });

function errorDetailOf(issue: SchemaIssue.Issue): string | undefined {
  const visit = (node: SchemaIssue.Issue, path: readonly PropertyKey[] = []): string | undefined => {
    const where = node._tag === "Pointer" ? [...path, ...node.path] : path;
    const annotation = (value: unknown) => typeof value === "string" && value ? value : undefined;
    switch (node._tag) {
      case "Pointer": return visit(node.issue, where);
      case "Composite": return visit(node.issues[0]!, where) ?? annotation(node.ast.annotations?.message);
      case "Filter": return visit(node.issue, where) ?? annotation(node.filter.annotations?.message);
      case "InvalidValue": return annotation(node.annotations?.message);
      case "MissingKey": return annotation(node.annotations?.messageMissingKey);
      case "UnexpectedKey": {
        const prefix = annotation(node.ast.annotations?.messageUnexpectedKey);
        return prefix ? prefix + ":" + String(where.at(-1)) : undefined;
      }
      case "InvalidType": return annotation(node.ast.annotations?.message);
      case "AnyOf": return annotation(node.ast.annotations?.message);
      case "Forbidden": return annotation(node.annotations?.message);
      default: return undefined;
    }
  };
  return visit(issue);
}

export function decodeReviewInput(raw: unknown): ReviewInput {
  const result = decodeReviewInputSchema(raw);
  if (Result.isSuccess(result)) return result.success;
  const detail = errorDetailOf(result.failure.issue);
  if (detail) {
    const separator = detail.indexOf(":");
    fail(separator < 0 ? detail : detail.slice(0, separator), detail);
  }
  fail("INVALID_REVIEW_INPUT");
}
