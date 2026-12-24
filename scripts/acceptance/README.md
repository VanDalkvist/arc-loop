# Arc 37 · installed actions

Use Node 26, npm 12 and a trusted POSIX directory. These opt-in probes install dependencies from npm in temporary projects; paths printed at startup contain local logs. Run from a checkout with the historical commit available, after `npm ci`:

```sh
out=$(mktemp -d)
git archive 70da6c37c9e9aff55836b3fe281add2b2b0b93e9 .arc-loop | tar -x -C "$out"
archive="$out/$(npm pack --silent --pack-destination "$out")"
node scripts/acceptance/actions.mjs "$archive" "$out/.arc-loop"
node scripts/acceptance/effect-recovery.mjs "$archive"
```

`actions.mjs` compares real CLI and stdio MCP outcomes, verifies exact historical files and checks installation of the authored skill. Its lexical smoke check does not evaluate that guidance. Check 6 is separate: follow the root README on the same revision and run its post-install examples against a disposable report promise. The onboarding test also mutates the command to a nonexistent one.

`effect-recovery.mjs` counts handler entry with Node Inspector and the official language-service process via diagnostics channels. It interrupts only its own disposable children using SIGKILL around publication of response and result. This checks process interruption on the current local filesystem, not machine power loss, remote exactly-once execution, or a malicious provider. The observer depends on the current entry and no-replace link implementation. It does not replace the sensor output.

The assessment gate covers cited checks of a frozen prediction, not completeness of natural-language requirements. The installed control rejects citing only the successful part of a two-check prediction. A prediction that omitted the second part altogether remains an evaluator's responsibility.
