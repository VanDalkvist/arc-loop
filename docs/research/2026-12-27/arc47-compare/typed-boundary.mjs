// Usage: node typed-boundary.mjs <snapshot-dir> old|new
// Compares the same requirement: stable domain code across message wording,
// preserved native cause, and whether adapters read a field rather than text.
import { pathToFileURL } from "node:url";
import { join } from "node:path";

const [dir, mode] = process.argv.slice(2);
if (!dir || !["old", "new"].includes(mode)) throw Error("usage: node typed-boundary.mjs <dir> old|new");
const op = join(dir, "src/modules/cli/operation.ts");
const { failure } = await import(pathToFileURL(op).href);
const native = new TypeError("native provider detail");
function codeOf(error) {
  const wrapped = error;
  return { code: wrapped.code, message: wrapped.message, hasNativeCause: wrapped.cause?.cause === native || wrapped.cause === native };
}
if (mode === "old") {
  let first, second;
  try { failure(new Error("OUTCOME_UNKNOWN: lost")); } catch (e) { first = codeOf(e); }
  try { failure(new Error("Wording was edited: lost")); } catch (e) { second = codeOf(e); }
  console.log(JSON.stringify({ mode, firstCode: first.code, secondCode: second.code, stable: first.code === second.code, readsField: false }));
} else {
  const { refusal, failureCode } = await import(pathToFileURL(join(dir, "src/modules/failure/index.ts")).href);
  const a = refusal("OUTCOME_UNKNOWN: lost", { code: "OUTCOME_UNKNOWN", cause: native });
  const b = refusal("Wording was edited", { code: "OUTCOME_UNKNOWN", cause: native });
  let first, second;
  try { failure(a); } catch (e) { first = codeOf(e); }
  try { failure(b); } catch (e) { second = codeOf(e); }
  console.log(JSON.stringify({ mode, firstCode: first.code, secondCode: second.code, stable: first.code === second.code,
    readsField: failureCode(a, "FALLBACK") === "OUTCOME_UNKNOWN",
    untypedIgnored: failureCode(new Error("OUTCOME_UNKNOWN: old wording"), "FALLBACK") === "FALLBACK",
    tag: a._tag, isError: a instanceof Error, nativePreserved: a.cause === native, wrapperCausePreserved: first.hasNativeCause }));
}
