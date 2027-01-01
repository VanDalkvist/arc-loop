# Guides and sensor for improving a project harness

Bundled trusted project package for ordinary Arc Loop work (Arc 43 and Arc 48), active by default in projects without their own `arc-loop.tools.json`. An owner can `disable` or `archive` it; if it is merely not connected in an existing project, `prepare --moment <moment>` shows `not_connected` with a `tools connect` action for the executing agent. The agent may connect trusted bundled tools itself within authority after judging the need; the package itself still runs no model, writes nothing, changes no tool composition and grants no authority.

All three actions declare decision moments. `harness-change-guide` and `harness-repetition-sensor` declare `planning`, `deviation` and `assessment`; `repeated-work-guide` declares `planning`, `tool-choice` and `assessment`. When the package is active, `prepare --moment <moment>` lists the matching actions as `momentTools` with their input address; `arc create`, `arc show` of an open arc, receipts (including a return after PASS) and `arc assess` already point to that contextual action.

## Guide: `harness-change-guide`

`arc-loop tools call harness-change-guide --payload '<JSON>' --json` (MCP: `tools_call_harness-change-guide`) returns questions and justification checks for a case where a promised outcome was missed or a passing result is questioned again.

Input supplies the observed case (`symptom`, `subject`, `evidence`), what protection existed (`protection.present` plus optional `kind`, `owner`, `place`, `timing`, `clarity`, `accuracy`), optional `recurrence` and an optional `proposed` change. The output separates four mechanisms — absence, late delivery, unclear signal and false warning — states which facts fit or contradict each, compares the possible actions (create, change, move the moment, disable, leave alone), and checks that the justification names the owner, place, authority and reconsideration condition. It reminds that a local test need not become a package and that an existing sufficient signal should not be duplicated. It never decides or records a change.

## Guide: `repeated-work-guide`

`arc-loop tools call repeated-work-guide --payload '<JSON>' --json` (MCP: `tools_call_repeated-work-guide`) handles ordinary work that already succeeds but repeats the same manual preparation. Input supplies `operation`, `subject`, `evidence`, optional `repetition` (`one-off`, `repeated`, `unknown`), optional `cost` (`occurrences`, `manualSteps`, `note`), checked `existingMeans` (`productCommand`, `projectTools`, `readyAnalog`, `readyAnalogName`, `checked`), `productBoundary` (`acceptedDecision`, `exclusion`) and optional `proposed` (`use-ready`, `create-local`, `change-local`, `leave-alone`, justification fields).

Its output compares those actions, names missing facts and requires the accepted product decision and this product's exclusion that the material must carry. `productCommand: available` or `readyAnalog: exists` counts as a ready means (`use-ready` consistent, duplicate not indicated); missing measured `cost` (`occurrences`, `manualSteps`) leaves create/change undetermined and the justification incomplete. It warns when a ready means should be used instead of a duplicate, when a one-off task does not justify a tool, when standard means were not checked, and when a generic universal report would not count. It never creates, edits, decides or changes composition.

## Sensor: `harness-repetition-sensor`

`arc-loop tools call harness-repetition-sensor --payload '<JSON>' --json` (MCP: `tools_call_harness-repetition-sensor`) compares one current case with caller-supplied past entries and, optionally with `arc`, with recorded runs and returns read through the read-only `readArc` port. It uses no lesson port.

It returns literal comparisons with relation `repeat_delivery` (same evidence, address or identity — the same return delivered again), `new_independent_case` (distinct evidence or return), `similar_symptom` (overlapping symptom wording with a different subject or revision) or `undetermined` (conflicting facts). Missing signal timing, clarity or accuracy stays in `unknowns`. The tool never declares the cause, frequency or a system-wide constraint proven; a repeat delivery or similar symptom is not a new independent case.

## Disabling and history

`arc-loop tools disable @arc-loop/harness-improvement` removes all actions from discovery and calls; a live MCP session keeps its earlier registration until reconnected, after which the old leaf fails with `TOOL_NOT_ACTIVE`. Plans, runs, assessments and lessons stay readable. Re-enabling creates no duplicate connection. Other projects keep their own composition and receive nothing automatically.
