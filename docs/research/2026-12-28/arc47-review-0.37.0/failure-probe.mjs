import { pathToFileURL } from "node:url";
const mod = await import(pathToFileURL(process.argv[2]).href);
const native = new TypeError("native detail");
const a = mod.refusal("OUTCOME_UNKNOWN: lost", { code: "OUTCOME_UNKNOWN", cause: native });
const b = mod.refusal("Wording was edited completely", { code: "OUTCOME_UNKNOWN", cause: native });
const c = mod.refusal("OUTCOME_UNKNOWN: lost");
const d = mod.refusal("Wording was edited completely: lost");
const e = new mod.DomainFailure({ code: "X", message: "human wording", cause: native });
const plain = new Error("OUTCOME_UNKNOWN: old wording");
console.log(JSON.stringify({
  explicitCodeStable: a.code === b.code && a.code === "OUTCOME_UNKNOWN",
  explicitCausePreserved: a.cause === native,
  isError: a instanceof Error, isDomainFailure: a instanceof mod.DomainFailure, tag: a._tag,
  defaultPrefix: [c.code, d.code], defaultPrefixStable: c.code === d.code,
  failureCodeFromField: [mod.failureCode(a, "FALLBACK"), mod.failureCode(e, "FALLBACK")],
  untypedTextIgnored: mod.failureCode(plain, "FALLBACK"),
  nativeErrnoPreserved: mod.failureCode(Object.assign(new Error("missing"), { code: "ENOENT" }), "FALLBACK"),
}, null, 2));
