# @arc-loop/arch-boundary · 0.1.1

Optional computational sensor for one [AP-020](https://github.com/ai-meatbags/arch-rules/blob/7071d05cb9c099e42f3923111700401cc0dbfe65/rules/modularity/AP-020.md) question: does the application decide which Effect diagnostics packages to accept **and** what the provider's error count means? This package owns the pattern, manifest and controls. The consumer owns role classification, activation and judgement. No rule catalogue, Arc Loop runtime dependency or default installation.

## Use with Arc Loop 0.28.0

Pack here with `npm pack --pack-destination "$OUT"`. In a disposable project with the reviewed host installed, using its local `arc-loop` executable:

```sh
npm install --ignore-scripts "$OUT/arc-loop-arch-boundary-0.1.1.tgz"
arc-loop tools add @arc-loop/arch-boundary --tool effect-boundary
file=src/modules/evidence-delivery/index.ts
payload=$(jq -n --arg file "$file" --rawfile source "$ARCHIVE_ROOT/$file" '{file:$file,source:$source,role:"application"}')
arc-loop tools call effect-boundary --payload "$payload" --json
```

Use non-sensitive text: CLI arguments may be visible locally. `file` is a label, never opened. `source` is supplied TypeScript (up to 64,000 characters, subject to argv limits); the sensor neither executes it nor reads the project. Omit `role` if unsure. The role is an assertion by the caller, not inferred from the path. On a32efc0, `createEvidenceDelivery` owns capture and delivery and `mappedObservation` decides the outcome; `src/composition/arc-loop.ts` wires them. This is the basis for declaring the former module `application`.

Save the full response, including tool revision, in a manual observation via `run observe` before `arc-loop tools disable @arc-loop/arch-boundary --tool effect-boundary`. A tool call alone creates no history. `ledger` can read that observation without the provider. See `consumer.test.mjs` for a complete example.

## Limits

`review` gives 1-based positions for the package guard, version predicate, its use and the result branch, plus the input SHA-256. It is advisory. The TypeScript AST pattern targets a top-level function with an early rejection by package and a local synchronous arrow version allowlist, followed by local aliases of the same receipt's response summary and a returned call mapping zero errors to PASS, otherwise FAIL. Since 0.1.1 the pattern excludes async predicates: negating an unawaited Promise cannot reject a version. Awaited calls are outside the pattern. No provider import is needed. No symbol resolution, control-flow proof, runtime reachability, alias reassignment analysis or cross-file tracking. Shadowing or dead code can mislead it. Other encodings and capture-only selection can be missed. `pattern-not-found` says only that this shape was absent. `unknown-role`, `outside-application` (composition, adapter, history) and `unparsed` give no compliance conclusion.

## Reproduce from this package directory

Use Node 26, npm 12, an absolute `ARC_TGZ` pointing to the reviewed Arc Loop 0.28.0 tarball, and a fresh output directory. The opt-in test installs both archives only inside a temporary consumer, checks seven controls, disables and uninstalls this provider, then reads the exact recorded reply.

```sh
npm ci --ignore-scripts
npm test
OUT=$(mktemp -d)
git -C "$(git rev-parse --show-toplevel)" archive a32efc0 | tar -x -C "$OUT"
npm pack --pack-destination "$OUT"
ARC_TGZ="$ARC_TGZ" SENSOR_TGZ="$OUT/arc-loop-arch-boundary-0.1.1.tgz" ARCHIVE_ROOT="$OUT" node --test consumer.test.mjs
```
