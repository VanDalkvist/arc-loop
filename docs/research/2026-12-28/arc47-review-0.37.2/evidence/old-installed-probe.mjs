import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
const pkgRoot = process.argv[2];
const f = await import(pathToFileURL(join(pkgRoot, 'node_modules/arc-loop/dist/modules/failure/index.js')).href);
const op = await import(pathToFileURL(join(pkgRoot, 'node_modules/arc-loop/dist/modules/cli/operation.js')).href);
const native = new TypeError('native provider detail');
const adapted = (e) => { try { op.failure(e); } catch (x) { return { code: x.code, causeKept: x.cause === e || x.cause?.cause === native }; } };
const implicitA = f.refusal('OUTCOME_UNKNOWN: lost');
const implicitB = f.refusal('Completely different wording: lost');
const explicitA = f.refusal('OUTCOME_UNKNOWN: lost', { code: 'OUTCOME_UNKNOWN', cause: native });
const explicitB = f.refusal('Completely different wording', { code: 'OUTCOME_UNKNOWN', cause: native });
const out = {
  version: '0.37.1',
  implicitCodes: [implicitA.code, implicitB.code],
  implicitAdapterCodes: [adapted(implicitA).code, adapted(implicitB).code],
  implicitMessageSuppliesCode: implicitA.code === 'OUTCOME_UNKNOWN' && implicitB.code !== implicitA.code,
  explicitCodes: [explicitA.code, explicitB.code],
  explicitAdapterCodes: [adapted(explicitA).code, adapted(explicitB).code],
  explicitAdapterCodesStable: adapted(explicitA).code === adapted(explicitB).code && adapted(explicitA).code === 'OUTCOME_UNKNOWN',
  causePreserved: explicitA.cause === native,
  fieldRead: f.failureCode(explicitA, 'FALLBACK') === 'OUTCOME_UNKNOWN',
  untypedIgnored: f.failureCode(new Error('OUTCOME_UNKNOWN: old wording'), 'FALLBACK') === 'FALLBACK',
};
console.log(JSON.stringify(out, null, 2));
