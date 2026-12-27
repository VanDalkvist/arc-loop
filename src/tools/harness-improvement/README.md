# Guide and sensor for improving a project harness

Optional project package for Arc 43. An owner attaches it with `arc-loop tools add @arc-loop/harness-improvement`; it is not in the default tool set. It runs no model, writes nothing, changes no tool composition and grants no authority.

Both tools declare the decision moments `planning`, `deviation` and `assessment`. When the package is active, `prepare --moment planning|deviation|assessment` lists them as `momentTools` with their input address; `arc create`, `arc show` of an open arc, receipts (including a return after PASS) and `arc assess` already point to that contextual action.

## Guide: `harness-change-guide`

`arc-loop tools call harness-change-guide --payload '<JSON>' --json` (MCP: `tools_call_harness-change-guide`) returns questions and justification checks for a case where a promised outcome was missed or a passing result is questioned again.

Input supplies the observed case (`symptom`, `subject`, `evidence`), what protection existed (`protection.present` plus optional `kind`, `owner`, `place`, `timing`, `clarity`, `accuracy`), optional `recurrence` and an optional `proposed` change. The output separates four mechanisms — absence, late delivery, unclear signal and false warning — states which facts fit or contradict each, compares the possible actions (create, change, move the moment, disable, leave alone), and checks that the justification names the owner, place, authority and reconsideration condition. It reminds that a local test need not become a package and that an existing sufficient signal should not be duplicated. It never decides or records a change.

## Sensor: `harness-repetition-sensor`

`arc-loop tools call harness-repetition-sensor --payload '<JSON>' --json` (MCP: `tools_call_harness-repetition-sensor`) compares one current case with caller-supplied past entries and, optionally with `arc`, with recorded runs and returns read through the read-only `readArc` port. It uses no lesson port.

It returns literal comparisons with relation `repeat_delivery` (same evidence, address or identity — the same return delivered again), `new_independent_case` (distinct evidence or return), `similar_symptom` (overlapping symptom wording with a different subject or revision) or `undetermined` (conflicting facts). Missing signal timing, clarity or accuracy stays in `unknowns`. The tool never declares the cause, frequency or a system-wide constraint proven; a repeat delivery or similar symptom is not a new independent case.

## Disabling and history

`arc-loop tools disable @arc-loop/harness-improvement` removes both actions from discovery and calls; a live MCP session keeps its earlier registration until reconnected, after which the old leaf fails with `TOOL_NOT_ACTIVE`. Plans, runs, assessments and lessons stay readable. Re-enabling creates no duplicate connection. Other projects keep their own composition and receive nothing automatically.
