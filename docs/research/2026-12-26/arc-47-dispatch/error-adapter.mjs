import { Schema as S, Data } from "effect";
import { failure } from "./src/modules/cli/operation.ts";

const root = new Error("root cause");
class RefusalSchema extends S.TaggedError()("RefusalBeforeCall", {
  code: S.String, message: S.String, detail: S.String, cause: S.Unknown
}) {}
class RefusalData extends Data.TaggedError("RefusalBeforeCall") {}

const schemaOld = new RefusalSchema({ code: "MISSING_PROVIDER_EXPORT", message: "old wording", detail: "d", cause: root });
const schemaNew = new RefusalSchema({ code: "MISSING_PROVIDER_EXPORT", message: "rewritten wording", detail: "d", cause: root });
const dataOld = new RefusalData({ code: "MISSING_PROVIDER_EXPORT", message: "old wording", detail: "d", cause: root });
function wrap(cause) { try { failure(cause); } catch (e) { return { code: e.code, message: e.message, outerCauseIsInput: e.cause === cause, inputCauseIsRoot: cause.cause === root }; } }
const rows = {
  plainPrefix: wrap(new Error("OUTCOME_UNKNOWN: no durable response")),
  plainReworded: wrap(new Error("Response lost: no durable response")),
  schemaTagged: { tag: schemaOld._tag, isError: schemaOld instanceof Error, message: schemaOld.message, causeIsRoot: schemaOld.cause === root, sameCodeAfterMessageEdit: schemaOld.code === schemaNew.code, adapter: wrap(schemaOld) },
  dataTagged: { tag: dataOld._tag, isError: dataOld instanceof Error, message: dataOld.message, causeIsRoot: dataOld.cause === root, adapter: wrap(dataOld) },
};
console.log(JSON.stringify(rows, null, 2));
