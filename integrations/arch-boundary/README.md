# @arc-loop/arch-boundary · 0.2.2

Optional computational sensor for one [AP-020](https://github.com/ai-meatbags/arch-rules/blob/7071d05cb9c099e42f3923111700401cc0dbfe65/rules/modularity/AP-020.md) question: does the application decide which Effect diagnostics packages to accept **and** what the provider's error count means? This package owns the pattern, manifest, measurement contract and controls. The consumer owns role classification, activation and judgement. No rule catalogue, Arc Loop runtime dependency or default installation.

## Measurement contract

Since 0.2.0 the descriptor declares a second, independent measurement contract with its own shape and meaning:

- contract `ap-020-file-boundary`, criterion `AP-020 boundary sensor reports no finding for the assigned file.`;
- pure `contract.cjs`: `input({target, source})` sends `{file, source, role: "application"}`; `interpret(response, {target, revision})` requires the exact file, rule, scope, role and source SHA-256 (`revision`). `pattern-not-found` with no findings is `PASS`, `review` with findings is `FAIL`, and any unconfirmed coverage (`unparsed`, missing fields, other role/scope) is `INCONCLUSIVE`. Confirmed outcomes carry `coverage: { target, revision }` for the host check. Never a self-declared verdict without source identity.
- The criterion is visible in `arc-loop tools call effect-boundary --schema`, `tools list` and `prepare`. With an active attachment and a plan check containing that exact text, the common `arc-loop arc check <arc> --target <project-relative-file>` uses the same path as any other measurement provider. The host independently checks assignment membership, target, revision before/after, package/tool identity and the contract fingerprint; changing the contract module creates a new contract rather than silently reinterpreting old facts.

## Use with Arc Loop 0.33.2

Pack here with `npm pack --pack-destination "$OUT"`. In a disposable project with the reviewed host installed, using its local `arc-loop` executable:

```sh
npm install --ignore-scripts "$OUT/arc-loop-arch-boundary-0.2.2.tgz"
arc-loop tools add @arc-loop/arch-boundary --tool effect-boundary
# direct sensor call with explicit role (advisory)
file=src/modules/evidence-delivery/index.ts
payload=$(jq -n --arg file "$file" --rawfile source "$ARCHIVE_ROOT/$file" '{file:$file,source:$source,role:"application"}')
arc-loop tools call effect-boundary --payload "$payload" --json
```

The direct sensor call remains advisory and needs no Arc Loop history. The measurement contract only accepts the declared application role; use it for a module the owner classified as an application module. `file` is a label, never opened; `source` is supplied TypeScript (up to 64,000 characters, subject to argv limits), and the sensor neither executes it nor reads the project. Omitting `role` gives `unknown-role` and therefore no measurement conclusion.

For history, `arc-loop arc assign`/`arc observe` still records any supplied fact and response as before. Use `arc check` only for a plan check whose text matches the contract criterion exactly. Save or verify before `arc-loop tools disable @arc-loop/arch-boundary --tool effect-boundary`; after disabling or removing the package, the recorded fact and decision remain readable and `arc verify` reports `CONTRACT_UNAVAILABLE` instead of recomputing through disabled code. See `consumer.test.mjs` and the Arc Loop 0.39 acceptance script for complete examples. Version 0.1.1 (without the measurement declaration) remains in history for older hosts.

## Limits

`review` gives 1-based positions for the package guard, version predicate, its use and the result branch, plus the input SHA-256. It is advisory. The TypeScript AST pattern targets a top-level function with an early rejection by package and a local synchronous arrow version allowlist, followed by local aliases of the same receipt's response summary and a returned call mapping zero errors to PASS, otherwise FAIL. Since 0.1.1 the pattern excludes async predicates: negating an unawaited Promise cannot reject a version. Awaited calls are outside the pattern. No provider import is needed. No symbol resolution, control-flow proof, runtime reachability, alias reassignment analysis or cross-file tracking. Shadowing or dead code can mislead it. Other encodings and capture-only selection can be missed. `pattern-not-found` says only that this shape was absent. `unknown-role`, `outside-application` (composition, adapter, history) and `unparsed` give no compliance conclusion.

## Reproduce from this package directory

Use Node 26, npm 12, an absolute `ARC_TGZ` pointing to the reviewed Arc Loop tarball, and a fresh output directory. The opt-in test installs both archives only inside a temporary consumer, checks seven controls, disables and uninstalls this provider, then reads the exact recorded reply.

```sh
npm ci --ignore-scripts
npm test
OUT=$(mktemp -d)
git -C "$(git rev-parse --show-toplevel)" archive a32efc0 | tar -x -C "$OUT"
npm pack --pack-destination "$OUT"
ARC_TGZ="$ARC_TGZ" SENSOR_TGZ="$OUT/arc-loop-arch-boundary-0.2.2.tgz" ARCHIVE_ROOT="$OUT" node --test consumer.test.mjs
```
