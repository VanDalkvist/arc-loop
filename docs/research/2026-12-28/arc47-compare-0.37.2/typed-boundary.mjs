// Usage: node typed-boundary.mjs <snapshot-dir> old|new
// Symmetric probe: the same requirement (message wording must not choose the
// code; explicit code and native cause must survive the CLI adapter).
import { pathToFileURL } from "node:url";
import { join } from "node:path";

const [dir, mode] = process.argv.slice(2);
if (!dir || !["old", "new"].includes(mode)) throw Error("usage: node typed-boundary.mjs <dir> old|new");
const { refusal, failureCode, DomainFailure } = await import(pathToFileURL(join(dir, "src/modules/failure/index.ts")).href);
const { failure } = await import(pathToFileURL(join(dir, "src/modules/cli/operation.ts")).href);
const native = new TypeError("native provider detail");
const adapted = (error) => {
  try { failure(error); } catch (e) { return { code: e.code, message: e.message, nativeChain: e.cause === error || e.cause?.cause === native }; }
};
if (mode === "old") {
  const a = refusal("OUTCOME_UNKNOWN: lost", { code: "OUTCOME_UNKNOWN", cause: native });
  const b = refusal("Completely different wording", { code: "OUTCOME_UNKNOWN", cause: native });
  const implicitA = refusal("OUTCOME_UNKNOWN: lost");
  const implicitB = refusal("Completely different wording: lost");
  const aa = adapted(a), ab = adapted(b), ia = adapted(implicitA), ib = adapted(implicitB);
  console.log(JSON.stringify({
    mode,
    explicitAdapterCodesStable: aa.code === ab.code && aa.code === "OUTCOME_UNKNOWN",
    explicitAdapterCode: [aa.code, ab.code],
    implicitMessageSuppliesCode: implicitA.code === "OUTCOME_UNKNOWN" && implicitB.code !== implicitA.code,
    implicitCodes: [implicitA.code, implicitB.code],
    implicitAdapterCodes: [ia.code, ib.code],
    causePreserved: a.cause === native,
    fieldRead: failureCode(a, "FALLBACK") === "OUTCOME_UNKNOWN",
    untypedIgnored: failureCode(new Error("OUTCOME_UNKNOWN: old wording"), "FALLBACK") === "FALLBACK",
  }));
} else {
  const a = refusal("OUTCOME_UNKNOWN", "OUTCOME_UNKNOWN: lost", { cause: native });
  const b = refusal("OUTCOME_UNKNOWN", "Completely different wording", { cause: native });
  const aa = adapted(a), ab = adapted(b);
  let implicitRejected = false, implicitError = null;
  try { refusal("OUTCOME_UNKNOWN: lost"); } catch (error) { implicitRejected = error instanceof TypeError && /explicit stable code/.test(error.message); implicitError = error.message; }
  let adapterImplicitRejected = false;
  try { refusal("Completely different wording: lost"); } catch (error) { adapterImplicitRejected = error instanceof TypeError; }
  // A caller cannot smuggle a message into the explicit code field either.
  let colonCodeRejected = false;
  try { refusal("OUTCOME_UNKNOWN: lost", "message"); } catch (error) { colonCodeRejected = error instanceof TypeError; }
  console.log(JSON.stringify({
    mode,
    explicitAdapterCodesStable: aa.code === ab.code && aa.code === "OUTCOME_UNKNOWN",
    explicitAdapterCode: [aa.code, ab.code],
    implicitMessageSuppliesCode: false,
    implicitRejected,
    implicitError,
    adapterImplicitRejected,
    colonCodeRejected,
    causePreserved: a.cause === native && aa.nativeChain,
    fieldRead: failureCode(a, "FALLBACK") === "OUTCOME_UNKNOWN",
    untypedIgnored: failureCode(new Error("OUTCOME_UNKNOWN: old wording"), "FALLBACK") === "FALLBACK",
    tag: a._tag,
  }));
}
