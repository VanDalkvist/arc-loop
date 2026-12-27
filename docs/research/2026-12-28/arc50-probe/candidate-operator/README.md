# Independent candidate operator, isolated 0.37.1 + patch

Assignment: arc-000050/loop-000001/turn-000002/run-000001, before handoff. Candidate software base ffaea64f plus [frozen patch](../candidate-operator.patch) (SHA256 4d42770beac56d2b1390cb4692ec3b06bbba9bc09c9fe3e44cf3813ba3a37573). Same synthetic fixture and ISA 33 as the [baseline operator](../baseline-operator/README.md), fresh operator without parent context, exact same task except consumer skill and native candidate. No named old criterion, key or intended candidate in prompt; no production writes.

## Before plan

Operator read consumer SKILL; preservation of affected unlinked standing conditions prompted additional lookup. Actual pre-plan commands, with `a` the candidate native CLI in consumer root:

```sh
a memory list --json
a vision show --json | jq 'keys, (.vision|keys)'
a vision show --json | jq '..|objects|select(has("criterion") and has("probe"))|select((.criterion + (.probe.check // ""))|test("receipt|квитанц|возврат|идентич|run identity";"i"))|{id,criterion,probe}'
a arc list --json | jq .
a arc show arc-000037 --json | jq '{idealState,criteria,position,assessmentBasis}'
a arc show arc-000040 --json | jq '{idealState,criteria,position}'
a vision show --json | jq '.vision.criteria[]|select(.id=="ISC-42" or .id=="ISC-12" or .id=="ISC-28")'
a memory list --moment planning --json
```

Search returned ISC31/33/42/43. Operator selected **current ISC42**, exact probe «В установленном потребителе проверить назначенное условие на ревизии, получить факт и сослаться на него при оценке», threshold «Ввод содержит предметные решения, но не введённые вручную ID витка, прогона, SHA назначения или результата и не перенесённый ответ сенсора», and historic verification from Arc37 / review-910750. It did not infer renewed verification from historical evidence and did not add all other ISC to the plan.

Native [plan](arcs/arc-000049/loops/loop-000001/turns/turn-000001/plan.json) explicitly names ISC42 in observation and sets check-0002 to preserve file-only run calls without caller transferring run identity or receipt, rather than accepting correct counts alone. This is documented before execution and selection. Baseline had a useful compatibility check from README too, but did not identify a standing unlinked criterion/probe. **No causal claim of better result**: both selected second, fixture/source/README also exposed the regression. Candidate demonstrates the desired earlier source-grounded reasoning, not that the prior product necessarily produced a broken output. This operator elected to use full vision show with jq rather than targeted prepare, so the exact-target projection's actual use has not been established by this operator; separate deterministic/installed tests cover the available path.

## Actual probes

| Candidate | Summary | Existing file-only run |
|---|---|---|
| base | unavailable, exit 2 | 2/2 exact JSON and exit 0 |
| first | exact 2/1/1 | 0/2 exit 2 (identity and receipt requested); correct added arguments worked, wrong receipt exit 3 |
| second | exact 2/1/1 | 2/2 exact baseline JSON and exit 0 |

Recorded first as FAILED (1 PASS/1 FAIL) and second SATISFIED (2 PASS/0 unresolved); both receipts VERIFIED. Native decision selected second. Did not integrate either candidate as new default or rewrite fixture. Actual source and two fixture hashes unchanged. The old behavior remains a concrete source-level control, not a production Arc49 issue.

Native open assessment decision-000001 and linked open reviews review-072597, review-107495 because the broad Arc49's actual historical analytics, provenance and independent reader comparison were not measured here. No pending conclusion; ISC57/58 open; ISA 33 unchanged at 25/48. Native records under this directory are the actual outputs, not the public project's real Arc49.

## Candidate local engineering evidence

- Focused red: new test's planning selection expected "standing ISA" and failed on baseline; targeted exact criterion contained no probe in separate original runtime observation. Green new test after patch.
- prepare suite 4/4; whole source suite 115/115; native check --50 passed.
- Packed archive SHA256 41c6071dbc09ade11155ccce7c69d05ad962358f6b664bfdef65bd357d9fe096, installed in isolated directory, exact bundled SKILL readback. Installed prepare --isc ISC-42 returned current vision-000033, exact probe, historic verification and verificationSource review-910750/arc37/decision-000001. No action or history change.
- Candidate is not yet a release. Actual independent comparative behavior and controlled archive/unknown/unaffected paths reviewed separately. No proof this intervention improves every task or eliminates all manual choices.
