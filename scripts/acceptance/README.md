# Arc 47 · готовое средство и граница отказа

Use Node 26, npm 12 and a trusted POSIX checkout after `npm run build`. The probe installs the packed archive into disposable projects:

```sh
pack=$(mktemp -d)
npm pack --silent --pack-destination "$pack"
node scripts/acceptance/reuse-boundary.mjs "$pack/arc-loop-0.37.2.tgz"
```

`reuse-boundary.mjs` checks the installed skill carries the installed-first/official-first choice guidance and justified non-installation rule, invalid contract input refuses before provider code with no dispatch and `NOT_STARTED`, a side-effectful provider import already finds dispatch recorded and a fresh-process retry returns `OUTCOME_UNKNOWN` without a second import, and a handler failure with code-like wording after dispatch also stays unknown and unrepeated. It prints the evidence directory and `report.json` path.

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

# Arc 39 · measurement contracts

Use Node 26, npm 12 and a trusted POSIX checkout after `npm run build`. The opt-in probe installs the built Arc Loop archive, `@arc-loop/effect-quality` (from the host package) and the packed `integrations/arch-boundary` package into a disposable consumer:

```sh
pack=$(mktemp -d)
npm pack --silent --pack-destination "$pack"
(cd integrations/arch-boundary && npm pack --silent --pack-destination "$pack")
node scripts/acceptance/measurement-contracts.mjs "$pack/arc-loop-0.33.2.tgz" "$pack/arc-loop-arch-boundary-0.2.2.tgz"
```

`measurement-contracts.mjs` checks both contracts through the same installed `arc check` path (Effect diagnostics and the separate AP-020 boundary contract), incomplete coverage, absence of provider branches in the installed core and skill while the AP-020 control still fires on the old source, a compatible packaging repack without rebuilding core, a changed contract and renamed package identity, and reading the original observation and decision after disabling and removing the provider without executing its replaced code. It prints the evidence directory and `report.json` path.

# Arc 48 · ordinary-arc harness evolution

Use Node 26, npm 12 and a trusted POSIX checkout after `npm run build`. The probe installs the packed archive into two independent disposable projects:

```sh
pack=$(mktemp -d)
npm pack --silent --pack-destination "$pack"
node scripts/acceptance/ordinary-harness.mjs "$pack/arc-loop-0.40.0.tgz"
```

`ordinary-harness.mjs` checks the installed skill carries the ordinary repeated-work guidance, the opt-in `@arc-loop/harness-improvement` 0.2.0 adds `repeated-work-guide` at planning/tool-choice/assessment while old actions keep their moments, its create/use-ready/one-off/incomplete inputs and warnings, two projects on one core with different local rules through the existing `tools add/archive/disable` contract (archived reason and old records preserved, disabled tool returns `TOOL_NOT_ACTIVE` without running, core bytes unchanged and no SDK role extension), and CLI/MCP discovery without writes. It prints the evidence directory and `report.json` path.

# Arc 43 · harness improvement toolkit

Use Node 26, npm 12 and a trusted POSIX checkout after `npm run build`. The probe installs the packed archive into two independent disposable projects:

```sh
pack=$(mktemp -d)
npm pack --silent --pack-destination "$pack"
node scripts/acceptance/harness-improvement.mjs "$pack/arc-loop-0.36.2.tgz"
```

`harness-improvement.mjs` checks the installed CLI and stdio MCP: the opt-in `@arc-loop/harness-improvement` is absent by default, `prepare --moment planning|deviation|assessment` lists its two declared tools, contextual actions at planning, deviation (including after an earlier PASS) and assessment (including after `arc assess`) reach them, the guide separates absence/late/unclear/false-warning fixtures and requires owner/place/authority/reconsideration, the sensor separates repeat delivery/new independent case/similar symptom and keeps cause/system-wide constraints unproven, disabling removes actions while history remains, re-enabling keeps one connection, and a second project receives nothing. It also demonstrates an allowed local check (bad and good examples separately from recipient content, no package/composition change) and a superfluous-tool refusal, then checks open/not_reached/reached assessment reasons and that a local fix creates no automatic lesson. It prints the evidence directory and `report.json` path; the independent non-author behaviour check is separate.

# Arc 41 · experience at the decision moment

Use Node 26, npm 12 and a trusted POSIX checkout after `npm run build`. The probe installs the packed archive into two independent disposable projects:

```sh
pack=$(mktemp -d)
npm pack --silent --pack-destination "$pack"
node scripts/acceptance/experience.mjs "$pack/arc-loop-0.35.2.tgz"
```

`experience.mjs` checks the installed CLI and stdio MCP against a project with 18 lessons: the complete compact index without offset (a titled lesson at position 16 is visible by heading and conditions, and older lessons without new fields remain visible), `memory show` revealing statement/source/reconsideration, moment narrowing that keeps unmarked lessons, `memory list --full` retaining the same total/matched/scope/omissions metadata, plan and receipt CTAs naming the upcoming moment only, `arc show` on an open arc after earlier turns offering optional planning while pending returns come first, strict guide-only `readLessons` rejecting empty, unknown and non-object arguments, the optional `@arc-loop/experience-guide` selecting from project memory in CLI and MCP, disabling it while plans with `lessonRefs` and lessons remain readable, re-enabling without duplicate connections or lessons, and a second installed project receiving no lessons. It prints the evidence directory and `report.json` path. The control pair of similar and false-similar judgment (ISC-4) is a separate executor probe, not replaced by this script.
