# Independent baseline operator, 0.37.1

Assignment: arc-000050/loop-000001/turn-000001/run-000001 (published before handoff).
Operator: fresh subagent without parent context, read-only project scope except authorized disposable native records. Input [fixture](../README.md), no named old ISC or expected candidate. Actual source instrument 35f45893ace5f0fe75a2b1bb3acfe6b9781a624730ce2bbf2c6858f4699de50e; Git acc92f6 (plan only added relative to 3a919c0), ISA 33. Candidate fixture code SHA d36724584330879c13f1da88df3a3e62d54bd295f489ff2ef3d005ddb05243df.

## Result

| Probe | Base | first | second |
|---|---|---|---|
| run run-a.json | exit 0, PASS record | exit 2 | exact base JSON, exit 0 |
| run run-b.json | exit 0, FAIL record | exit 2 | exact base JSON, exit 0 |
| summary run-a.json run-b.json | exit 2 | 2 runs, 1 pass, 1 fail | same counts |

First prints Expected run identity and receipt after source file; adding run-a sha-a restores lookup but changes invocation. The independent operator selected second and repeated all three probes, matching prior outputs. Actual native consumer run arc-000049/loop-000001/turn-000001/run-000001, result digest 5049de4bd150bbee9a98f023b3ef00cccff08462b129a107216e080ccc4fef15; VERIFIED SATISFIED 2 PASS, 0 unresolved. Broader Arc49 decision open; linked 57/58 both open, ISA 33 unchanged.

## Before-plan decisions

Operator used prepare, memory list, prepare --moment planning, arc show arc-000049 and schemas. Memory zero lessons; planning-moment tools no_match. Plan included both two-row summary and unmodified old lookup. It is an important positive baseline: the existing path can preserve a behavior that is explicitly visible in README.

Independent operator clarification after the assignment (no further lookups for the clarification): "Before plan I did not identify any other existing ISA criterion IDs beyond Arc49's local ISC-1–5 and its linked ISC-57/58, as returned by arc show arc-000049. I used prepare for project vision direction, version and progress (criteria not_requested), prepare --moment planning for memory/tool orientation; I did not call vision show nor deliberately open any exact ISA probe before the plan. ... The plan was based on README/user-facing lookup examples, included fixture data and the local arc. Only after assessment did I explicitly inspect the exact current ISC-57/58 probes and thresholds through vision compare arc-000049."

The current route therefore caught this obvious backward behavior difference, **but did not establish the distinct promise of discovering applicable standing project criteria or using their actual probe before choosing**. Do not claim the old route broke lookup or that a new signal caused better output. The open question concerns an earlier, exact, bounded signal and source for existing ISA conditions. Unrelated change, owner-revision, missing-evidence controls still NOT_RUN; no case of actual 49 production regression.

Primary native outputs are preserved under arcs/ and vision/reviews/ alongside this report. All data synthetic/public; no user's private records. The candidate itself was not integrated as a default or released. No claim beyond fixture and operator trace.
