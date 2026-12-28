# История доступности и развития харнесса Arc Loop

28 декабря 2026. Срез Git [255c1b23](https://github.com/VanDalkvist/arc-loop/tree/255c1b233c258b5680a7094c3f8f7e1f69c71e56). Дополнение к аудитам 39/40/41/43/47/44/49/48. [Машиночитаемые данные](arc-loop-harness-capability-history.json).

## Что выяснилось

**Из 6 поставленных листьев в 0.25.0 стало 11 в 0.40.1, но по умолчанию всё это время подключено пять.** Поэтому отсутствие вызова optional guide нельзя считать регрессом без проверки его доступности именно в рабочем проекте и момент решения. Рост описателей не означает рост реально используемых возможностей.

Основные приобретения 39–50 — не только новые коробочки. Привязка договора, контекстное обнаружение, индекс уроков, замыкание Vision, восстановление намерения и история — возможности ядра/skill, которыми можно пользоваться без вызова Guide/Sensor/Gate. В сравнении нужны две линии:

- Наличие: релиз/коммит → поставка пакета → активное подключение в проекте → регистрация/совместимость в конкретном процессе.
- Поведение: обнаружение → вызов с входами → полученный сигнал → наблюдаемый выбор → результат у получателя → перенос на независимый случай.

Вторая линия восстанавливается по первичным сессиям, а не по этой таблице. Числа не оценка качества.

## 1. Карта версий и поставки

Сверены 22 точных тега: Git tree, корневой package.json, package/manifest blobs отдельных поставщиков. Корневой arc-loop.tools.json отсутствует в каждом Git-срезе. Для свежего проекта без файла работают arcLoop.defaultTools, если пакеты действительно установлены. [Код чтения/дефолтов 0.36.2](https://github.com/VanDalkvist/arc-loop/blob/5ed782d8d8c1519153a658a7199467ce8b72018e/src/modules/project-tools/index.ts#L190-L239). Наличие другого локального файла, различие установленного инструмента и Git-версии или живой MCP-регистрации остаётся неизвестным. Срез не заменяет проверку сессии.

| Точный релиз | Листьев поставлено | Дефолтных | Опыт, версия пакета | Улучшение харнесса | Повторная работа |
|---|---:|---:|---|---|---|
| [0.25.0](https://github.com/VanDalkvist/arc-loop/tree/b09e2280b17b36f9045d6ef7e7dd0f249cdb046b) | 6 | 5 | — | — | — |
| [0.29.0](https://github.com/VanDalkvist/arc-loop/tree/3e5c54fae9c40f1a5d35aa50f5a44503f35b2cc2) | 6 | 5 | — | — | — |
| [0.30.0](https://github.com/VanDalkvist/arc-loop/tree/adf65870b0cc97c5ce5bf26aab3a6ee93d9b062e) | 6 | 5 | — | — | — |
| [0.31.0](https://github.com/VanDalkvist/arc-loop/tree/4515e78b2b8d0e2f755353cd39df8dcf7b70d4e7) | 6 | 5 | — | — | — |
| [0.32.0](https://github.com/VanDalkvist/arc-loop/tree/d1d8eccdb0d5699df2ab7072b2ded94b3272d243) | 7 | 5 | — | — | — |
| [0.33.0](https://github.com/VanDalkvist/arc-loop/tree/8668e71f29ef9625035fd8775db0cdaa33b8133a) | 7 | 5 | — | — | — |
| [0.33.2](https://github.com/VanDalkvist/arc-loop/tree/781c9a9f29dfdf58bac76abc9f7d767a2572ac30) | 7 | 5 | — | — | — |
| [0.34.0](https://github.com/VanDalkvist/arc-loop/tree/1e32188eea4b461c22a75b5160d6d3b94098b293) | 7 | 5 | — | — | — |
| [0.34.1](https://github.com/VanDalkvist/arc-loop/tree/1f6a6ea1acb96ae92470055530ebceaabeb6fbbe) | 7 | 5 | — | — | — |
| [0.35.0](https://github.com/VanDalkvist/arc-loop/tree/1fb1f817260172f591b7db62ec24ea10b1baa7d3) | 8 | 5 | 0.1.0 | — | — |
| [0.35.2](https://github.com/VanDalkvist/arc-loop/tree/7072671bf9bd0598829781603b7ebb68f7455f03) | 8 | 5 | 0.1.0 | — | — |
| [0.36.0](https://github.com/VanDalkvist/arc-loop/tree/dfc2e7a5cd6478a62667cbb7373565c188a74237) | 10 | 5 | 0.1.0 | 0.1.0 | — |
| [0.36.2](https://github.com/VanDalkvist/arc-loop/tree/5ed782d8d8c1519153a658a7199467ce8b72018e) | 10 | 5 | 0.1.0 | 0.1.1 | — |
| [0.36.4](https://github.com/VanDalkvist/arc-loop/tree/c183dd2845f6997a5ab0a21bd8ac8e2960c358bb) | 10 | 5 | 0.1.0 | 0.1.1 | — |
| [0.37.2](https://github.com/VanDalkvist/arc-loop/tree/ee403fde43ad060a317a3e1245674675fbd6df36) | 10 | 5 | 0.1.1 | 0.1.2 | — |
| [0.37.4](https://github.com/VanDalkvist/arc-loop/tree/fa10ef07be547bdbfc2450162e78c4fd582b8e68) | 10 | 5 | 0.1.1 | 0.1.2 | — |
| [0.38.0](https://github.com/VanDalkvist/arc-loop/tree/78bf88b0334cf32068c995fe363cc833a139c5da) | 10 | 5 | 0.1.1 | 0.1.2 | — |
| [0.39.0](https://github.com/VanDalkvist/arc-loop/tree/785588183bf1b7854ae98fc8ba9001bae2098afd) | 10 | 5 | 0.1.1 | 0.1.2 | — |
| [0.39.1](https://github.com/VanDalkvist/arc-loop/tree/cfe3db97a9eb5435093d1f81ea302f683190c78e) | 10 | 5 | 0.1.1 | 0.1.2 | — |
| [0.39.2](https://github.com/VanDalkvist/arc-loop/tree/1a5e98ab7a5a062b85e61e67e44b1d0bf8d9a8f8) | 10 | 5 | 0.1.1 | 0.1.2 | — |
| [0.40.0](https://github.com/VanDalkvist/arc-loop/tree/fa2ef8a14b7e5a600f4ea21a20f0310a41d69add) | 11 | 5 | 0.1.1 | 0.2.0 | 0.2.0 |
| [0.40.1](https://github.com/VanDalkvist/arc-loop/tree/f6800de441419db44b981fbc44f1f58d64ee3337) | 11 | 5 | 0.1.1 | 0.2.1 | 0.2.1 |

Числа из manifest.tools и bundleDependencies, а не release notes. Версии пакетов и хэши каждого описателя в JSON. В 47-й меняются версии нескольких пакетов (release-evidence 0.2.1→0.2.2, experience-guide 0.1.0→0.1.1, outcome-review 0.1.0→0.1.1, harness-improvement 0.1.1→0.1.2), но те же manifest blobs: не добавился новый лист. 48-я добавляет repeated-work-guide, затем правит его смысл допуска в 0.40.1; это изменение существующей коробочки, а не двенадцатый лист.

## 2. Что именно внутри коробочек

| ID | Роль | Первое найденное материальное появление | Доступность из свежей поставки | Что сообщает |
|---|---|---|---|---|
| semver-change-guide | guide / inferential | [0.12.0](https://github.com/VanDalkvist/arc-loop/blob/f5c7e4fce1db02ef2db590ff7a6a59f3c0a8dffe/src/tools/release-evidence/arc-loop-tools.json) (предыстория) | по умолчанию | Decide whether a completed change set warrants a bump, what contract actually changed, or why this is not a release. The caller interprets the change, not the commit label. Does not publish. |
| git-release-observation | sensor / computational | [0.12.0](https://github.com/VanDalkvist/arc-loop/blob/f5c7e4fce1db02ef2db590ff7a6a59f3c0a8dffe/src/tools/release-evidence/arc-loop-tools.json) (предыстория) | по умолчанию | Read independent, time-bounded remote Git source-release facts for one intended version: exact tag and commit, manifest and ancestry from the actually fetched release branch. Does not publish or accept work. |
| git-release-claim | gate / computational | [0.12.0](https://github.com/VanDalkvist/arc-loop/blob/f5c7e4fce1db02ef2db590ff7a6a59f3c0a8dffe/src/tools/release-evidence/arc-loop-tools.json) (предыстория) | по умолчанию | Decide whether an assertion that a particular Git source release was published is supported by a fresh bounded Git snapshot and exact tag re-read. Does not promise the branch has not advanced; never authorizes an arc outcome, installation or registry publication. |
| isa-draft-guide | guide / inferential | [0.16.0](https://github.com/VanDalkvist/arc-loop/blob/210fc75166b1e340985d3e996ca3b97e4f977c9d/src/tools/isa-quality/tools.json) (предыстория) | по умолчанию | Frame an observable micro-ISA before opening an arc: independent criteria, named probes, and honest fog. Returns questions and a worked example, not acceptance. |
| isa-draft-review | sensor / inferential | [0.16.0](https://github.com/VanDalkvist/arc-loop/blob/210fc75166b1e340985d3e996ca3b97e4f977c9d/src/tools/isa-quality/tools.json) (предыстория) | по умолчанию | Review a proposed micro-ISA by asking criterion-specific questions about atomicity, falsifiability, evidence and coverage, and surfacing explicit draft gaps. Requires the agent's semantic judgement; never declares the arc acceptable. |
| effect-file-diagnostics | sensor / computational | [0.18.0](https://github.com/VanDalkvist/arc-loop/blob/832a901ff8c0aed7234321b68d22a0b9b61f1982/src/tools/effect-quality/tools.json) (предыстория) | опциональное | Read the configured official Effect diagnostics for one local TypeScript file. Returns native rule, code, location, tool versions and coverage; an unavailable checker or unchecked file is not a clean result. Does not install, patch or fix anything. |
| outcome-review | sensor / inferential | [0.32.0](https://github.com/VanDalkvist/arc-loop/blob/d1d8eccdb0d5699df2ab7072b2ded94b3272d243/src/tools/outcome-review/tools.json) (предыстория) | опциональное | Before accepting a promise, inspect all attempts including failures against the original criteria. The reviewer applies the rubric; no model, dispatch, verdict or independence certification. |
| experience-guide | guide / inferential | [0.35.0](https://github.com/VanDalkvist/arc-loop/blob/1fb1f817260172f591b7db62ec24ea10b1baa7d3/src/tools/experience-guide/tools.json), арка 41 | опциональное | Before a decision or after the task changes, find project lessons that may change this choice by decision moment and stated conditions. Returns candidate headings, conditions, omitted counts and applicability questions for the agent; does not apply a lesson, judge transfer or grant authority. |
| harness-change-guide | guide / inferential | [0.36.0](https://github.com/VanDalkvist/arc-loop/blob/dfc2e7a5cd6478a62667cbb7373565c188a74237/src/tools/harness-improvement/tools.json), арка 43 | опциональное | Before changing a project's checks, guides or tools after a deviation or repeated work, distinguish absence, late delivery, unclear result or false warning, and weigh creating, changing, moving the moment, disabling or leaving the harness alone. Returns questions and required justification fields; never decides, edits, connects or disables anything. |
| harness-repetition-sensor | sensor / inferential | [0.36.0](https://github.com/VanDalkvist/arc-loop/blob/dfc2e7a5cd6478a62667cbb7373565c188a74237/src/tools/harness-improvement/tools.json), арка 43 | опциональное | After a deviation or when returning to a past result, compare the case, subject, signal availability moment and past experience. Separates a new independent case, a repeat delivery and a merely similar symptom, and keeps unknown causes and system-wide constraints unproven. Returns comparison input only; no verdict, model or authority. |
| repeated-work-guide | guide / inferential | [0.40.0](https://github.com/VanDalkvist/arc-loop/blob/fa2ef8a14b7e5a600f4ea21a20f0310a41d69add/src/tools/harness-improvement/tools.json), арка 48 | опциональное | On an ordinary arc, even when the current result has no error, decide whether repeated manual preparation should stay one-off, use a ready analog or become a changed or new local product tool. Weigh its measured cost, checked standard means, accepted product decision and exclusion that the material must carry, and the justification to keep it replaceable. Returns questions and checks; never creates, edits, decides or grants authority. |

Важная граница: git-release-claim — единственный Gate в этих пакетах, узкая проверка утверждения о публикации Git-релиза. Это не общая приёмка арки. Guide и inferential sensor возвращают материал для суждения; код не подменяет агентское решение.

Команды в 0.36.2: tools list, tools add <package> [--tool <id>], tools enable/disable/remove/archive (владельческие операции; archive с причиной), tools call <id> --payload <JSON> ([CLI](https://github.com/VanDalkvist/arc-loop/blob/5ed782d8d8c1519153a658a7199467ce8b72018e/src/modules/cli/project-tools.ts#L66-L140)). tools call <id> --schema — раскрытие, не исполнение обработчика; у подключённого MCP проверяется tools/list, старая регистрация требует reconnect после изменений. prepare --tool-role и prepare --moment читают cards, но сами не вызывают их.

## 3. Возможности ядра и guidance

| Источник | Наблюдаемая поверхность | Что изменилось |
|---|---|---|
| Предыстория, [0.29.0](https://github.com/VanDalkvist/arc-loop/blob/3e5c54fae9c40f1a5d35aa50f5a44503f35b2cc2/src/modules/cli/index.ts) | arc create/list/show/plan/assign/observe/check/verify/decide/assess | Core commands; read and freeze actual assignment, return precise observations, assess separately. |
| Предыстория, [0.25.0](https://github.com/VanDalkvist/arc-loop/blob/b09e2280b17b36f9045d6ef7e7dd0f249cdb046b/src/modules/prepare/index.ts) | prepare | Core read-only project direction, work and available tools; no handlers. |
| Арка 39, [0.33.0](https://github.com/VanDalkvist/arc-loop/blob/8668e71f29ef9625035fd8775db0cdaa33b8133a/src/modules/cli/index.ts) | arc check <arc> --target <path>; arc verify <arc> | Provider owns criterion and interpreter; coverage/revision match; original receipt remains readable, recalculation is separate. |
| Арка 40, [0.34.0](https://github.com/VanDalkvist/arc-loop/blob/1e32188eea4b461c22a75b5160d6d3b94098b293/src/modules/cli/prepare.ts) | prepare --tool-role guide/sensor/gate; --query <text>; --all-tools | Compact context, literal/role candidates and separate full catalog; no invocation. |
| Арка 40, [0.34.1](https://github.com/VanDalkvist/arc-loop/blob/1f6a6ea1acb96ae92470055530ebceaabeb6fbbe/src/modules/cli/arc.ts) | arc plan <arc> --sensor <offered measurement address> --question <text> --prediction <JSON>; arc check <arc> --plan <plan-address> --target <path> | Preserve selected contract identity and exact plan; old revoked contract not silently substituted. --sensor is the plan selection in 0.34.1; exact plan address is passed to arc check, which no longer asks for a second sensor choice. |
| Арка 41, [0.35.0](https://github.com/VanDalkvist/arc-loop/blob/1fb1f817260172f591b7db62ec24ea10b1baa7d3/src/modules/prepare/index.ts) | memory list --moment <moment>; prepare --moment <moment>; memory show <lesson> | Complete compact lesson candidate list, original full lesson read, moment-specific CTA; no automatic application. |
| Арка 43, [0.36.0](https://github.com/VanDalkvist/arc-loop/blob/dfc2e7a5cd6478a62667cbb7373565c188a74237/src/modules/prepare/index.ts) | prepare --moment planning/deviation/assessment | Attachable tool descriptors can declare moments; only active compatible tool cards listed; no auto call. |
| Арка 46, [0.36.4](https://github.com/VanDalkvist/arc-loop/blob/c183dd2845f6997a5ab0a21bd8ac8e2960c358bb/src/skills/arc-loop/SKILL.md) | vision compare <arc>; vision review <arc> --payload <JSON> | Ordinary authorized grounded confirm of active linked condition after reached; open/retain/authority distinct, no automatic ISA changes. |
| Арка 47, [0.37.2](https://github.com/VanDalkvist/arc-loop/blob/ee403fde43ad060a317a3e1245674675fbd6df36/src/skills/arc-loop/SKILL.md) | prepare --moment planning/tool-choice; installed-source lookup; existing optional discovery | Skill guidance not a new guide or sensor. Typed errors and predispatch checks preserve refusal versus unknown outcome; positive skill acquisition not proven by code release. |
| Арка 50, [0.37.4](https://github.com/VanDalkvist/arc-loop/blob/fa10ef07be547bdbfc2450162e78c4fd582b8e68/src/skills/arc-loop/SKILL.md) | vision show; prepare --isc <id> / --query; ordinary plan/assess | Use relevant unlinked active prior conditions without mandatory all-ISA rechecks; no additional command/box created. |
| Арка 44, [0.38.0](https://github.com/VanDalkvist/arc-loop/blob/78bf88b0334cf32068c995fe363cc833a139c5da/src/modules/cli/vision.ts) | vision show --isc <id>; vision show --decision <version>/decisions/<index>; arc show; vision compare | Lineage, appliedLessons, late decisions, arc-loop.research.json pointers; pointer not proof of reading. 0.39.2 fixed invalid history route. |
| Арка 49, [0.39.0](https://github.com/VanDalkvist/arc-loop/blob/785588183bf1b7854ae98fc8ba9001bae2098afd/src/modules/cli/history.ts) | history vision/runs/compare/case [--revision <commit>] | Deterministic read-only projection of selected native snapshots; source and uncertainty preserved, no session invocation or application facts supplied by these records. |
| Арка 48, [0.40.0](https://github.com/VanDalkvist/arc-loop/blob/fa2ef8a14b7e5a600f4ea21a20f0310a41d69add/src/skills/arc-loop/SKILL.md) | prepare --moment planning/tool-choice/assessment; tools call repeated-work-guide | Core skill and optional guide; local tool creation/reuse via existing owner connection, no extra arc/gate. 0.40.1 corrected ready standard product command and measured-cost requirements. |

Релиз происхождения означает первую проверенную реализацию в исследованной последовательности, не доказательство повседневного применения. Arc39 дорабатывала provider-owned measurement, 40 — контекстный выбор и точный договор; новые независимые коробочки появились в 41/43/48. Арки 44/49 создают read-only инструменты ядра, а не очередные подключаемые Guide, Sensor или Gate. В 47 нет новой коробки официального поиска: guidance находится в skill и code boundary. 46 не добавила автоматическую мутацию ISA, только нормальный путь evidence-grounded review. 50 не добавила обязательные ручные команды.

## 4. Реальные конфигурации конкретных проб

Это первичные проектные файлы в опубликованных материалах, а не конфиг корневой разработки Arc Loop. Они показывают выбор в сохранённой точке, не удостоверяют вызов или соответствие раньше/позже.

| Срез | Доказанное подключение сверх пяти дефолтных |
|---|---|
| [2026-12-27/arc43-independent-probe](https://github.com/VanDalkvist/arc-loop/blob/255c1b233c258b5680a7094c3f8f7e1f69c71e56/docs/research/2026-12-27/arc43-independent-probe/arc-loop.tools.json) | harness-change-guide@0.1.1 (active); harness-repetition-sensor@0.1.1 (active) |
| [2026-12-28/arc48-executor-oneoff](https://github.com/VanDalkvist/arc-loop/blob/255c1b233c258b5680a7094c3f8f7e1f69c71e56/docs/research/2026-12-28/arc48-executor-oneoff/arc-loop.tools.json) | harness-change-guide@0.2.0 (active); harness-repetition-sensor@0.2.0 (active); repeated-work-guide@0.2.0 (active) |
| [2026-12-28/arc48-executor-probe](https://github.com/VanDalkvist/arc-loop/blob/255c1b233c258b5680a7094c3f8f7e1f69c71e56/docs/research/2026-12-28/arc48-executor-probe/arc-loop.tools.json) | harness-change-guide@0.2.0 (active); harness-repetition-sensor@0.2.0 (active); repeated-work-guide@0.2.0 (active); comparison-decisions-sensor@0.1.0 (active); comparison-exclusion-sensor@0.1.0 (active); comparison-flags-sensor@0.1.0 (active); comparison-sections-sensor@0.1.0 (active); comparison-sheet-draft@0.1.0 (active) |
| [2026-12-28/arc48-executor-ready-analog](https://github.com/VanDalkvist/arc-loop/blob/255c1b233c258b5680a7094c3f8f7e1f69c71e56/docs/research/2026-12-28/arc48-executor-ready-analog/arc-loop.tools.json) | harness-change-guide@0.2.0 (active); harness-repetition-sensor@0.2.0 (active); repeated-work-guide@0.2.0 (active) |
| [arc48-remediation/reader-a](https://github.com/VanDalkvist/arc-loop/blob/255c1b233c258b5680a7094c3f8f7e1f69c71e56/docs/research/2026-12-28/arc48-remediation/reader-a/arc-loop.tools.json) | harness-change-guide@0.2.1 (active); harness-repetition-sensor@0.2.1 (active); repeated-work-guide@0.2.1 (active); comparison-sheet-check@1.0.0 (active); comparison-sheet-draft@1.0.0 (active) |
| [arc48-remediation/reader-b](https://github.com/VanDalkvist/arc-loop/blob/255c1b233c258b5680a7094c3f8f7e1f69c71e56/docs/research/2026-12-28/arc48-remediation/reader-b/arc-loop.tools.json) | harness-change-guide@0.2.1 (active); harness-repetition-sensor@0.2.1 (active); repeated-work-guide@0.2.1 (active); comparison-decisions-sensor@0.1.0 (active); comparison-exclusion-sensor@0.1.0 (active); comparison-flags-sensor@0.1.0 (active); comparison-sections-sensor@0.1.0 (active); comparison-sheet-draft@0.1.0 (active) |
| [2026-12-28/arc48-successor-issue05](https://github.com/VanDalkvist/arc-loop/blob/255c1b233c258b5680a7094c3f8f7e1f69c71e56/docs/research/2026-12-28/arc48-successor-issue05/arc-loop.tools.json) | harness-change-guide@0.2.0 (active); harness-repetition-sensor@0.2.0 (active); repeated-work-guide@0.2.0 (active); comparison-decisions-sensor@0.1.0 (archived); comparison-exclusion-sensor@0.1.0 (archived); comparison-flags-sensor@0.1.0 (archived); comparison-sections-sensor@0.1.0 (archived); comparison-sheet-draft@0.1.0 (archived); notice-approved-variant-sensor@0.1.0 (active); notice-decisions-sensor@0.1.0 (active); notice-draft@0.1.0 (active); notice-exclusion-sensor@0.1.0 (active); notice-flags-sensor@0.1.0 (active); notice-tooling-sensor@0.1.0 (active) |

Первичный [tools-list Arc43](https://github.com/VanDalkvist/arc-loop/blob/255c1b233c258b5680a7094c3f8f7e1f69c71e56/docs/research/2026-12-27/arc43-independent-probe/tools-list.json) дополнительно содержит именно две активные коробочки harness-improvement 0.1.1 и defaults. Arc48 — различные рабочие продукты/варианты, не «11+5+6» новых глобальных tools: локальный editorial пакет 0.1.0 архивирован для изменившегося условия, notice пакет 0.1.0 активен. Remediation reader A подключил двухлистовый собственный field-notes-comparison-sheet, B — пять ранее готовых field-notes-editorial; оба имеют три active guide/sensor leaves @arc-loop/harness-improvement 0.2.1. Не путать product boxes с Arc Loop distribution.

У Arc40 cold-operator [первичная сравнительная запись](https://github.com/VanDalkvist/arc-loop/blob/255c1b233c258b5680a7094c3f8f7e1f69c71e56/docs/research/2026-12-25/arc-40-cold-operator-evidence.md) подтверждает 7 доступных карточек в настроенной probe (два guides, четыре sensors, один gate — состав не равен дефолту); в B явный role filter, выбор Effect diagnostic и отбрасывание других кандидатов. В контрольном кейсе guide появляется по декларации, marker только после явного вызова. Это не основание объявить, что тот же набор был подключён на 44/49. В 47 [аудит](https://github.com/VanDalkvist/arc-loop/blob/255c1b233c258b5680a7094c3f8f7e1f69c71e56/docs/research/2026-12-28/arc-47-session-comparative-audit.md) обнаружил 15/15 lesson headings до плана, не вызовы optional Guide/Sensor автора; это именно не доказанное применение, а не отсутствие возможностей.

## 5. Почему предыдущая аналитика не дала требуемую картину

На pinned 0.40.1 [код history.case](https://github.com/VanDalkvist/arc-loop/blob/f6800de441419db44b981fbc44f1f58d64ee3337/src/modules/history/index.ts#L810-L971):

1. availabilityReport собирает distribution и config **выбранного снимка**, не историческую конфигурацию каждой арки и не сессию исполнителя. В выдаче scope=snapshot_distribution. Даже при точном снимке uncommitted config, installed CLI и live MCP неизвестны.
2. invocationOrContract ищет selectedContracts, localAssignments, dispatch.json, response.json, typed measurement в native Run. Это не полный аудит tools call и ответа Guide/Sensor/Gate. Состояние not_recorded_in_native_records не означает отсутствие фактического вызова; выбранный contract ещё не означает применение.
3. observedApplication и transfer остаются unknown по конструированию: продукт сознательно не трактует произвольный текст как наблюдаемый эффект и не выдумывает перенос. Источник отдельной сессии обязателен для этих фактов.
4. history compare отражает публикацию назначения относительно observation. Временная граница реальной делегации неизвестна native records. Из этого нельзя получить очередность реальных вызовов, сигналы, решение и цену ручных действий.
5. Arc44 уже внедрил указатели arc-loop.research.json, и arc show открывает их; указатель сам по себе не подтверждает, что агент прочёл материал или применил его. Это естественный путь к первичным картам; не нужно менять неизменённые local assessments ради позднего факта.

Независимый [аудит достаточности](https://github.com/VanDalkvist/arc-loop/blob/255c1b233c258b5680a7094c3f8f7e1f69c71e56/docs/research/2026-12-28/arc49-analytics-sufficiency-audit.md) уже установил отсутствие typed measurement receipts в изученных 508 checks и различие между old self-report и late source correction по Arc48. Это не означает, что никто не измерял и не пользовался инструментами. Точность родной аналитики истории и полнота наблюдений поведения различны.

### Что было потеряно при проекции сессий в graph

В исходном состоянии 255c1b23 буквально проверены строки JSON (case-insensitive, не парсинг событий):

| Граф | Узлов / рёбер | sensor | guide | tools call | prepare |
|---|---:|---:|---:|---:|---:|
| [arc-000044](https://github.com/VanDalkvist/arc-loop/blob/255c1b233c258b5680a7094c3f8f7e1f69c71e56/docs/research/2026-12-28/arc-44-session-graph.json) | 33/46 | 0 | 0 | 0 | 4 |
| [arc-000049](https://github.com/VanDalkvist/arc-loop/blob/255c1b233c258b5680a7094c3f8f7e1f69c71e56/docs/research/2026-12-28/arc-49-session-graph.json) | 39/48 | 0 | 0 | 0 | 0 |
| [arc-000048](https://github.com/VanDalkvist/arc-loop/blob/255c1b233c258b5680a7094c3f8f7e1f69c71e56/docs/research/2026-12-28/arc-48-session-graph.json) | 57/65 | 0 | 0 | 0 | 0 |

Это прямое свидетельство недостаточной детализации проекции, **не статистика реального использования**. Даже 4 вхождения prepare у 44 не равно 4 исполнениям. Два графа содержат ноль упоминаний prepare, несмотря на отдельное исследование вызовов. Предыдущие карты фиксируют chronology/review/run status; их нужно дополнить событиями command input/result и связями с последующим действием из исходных логов.

## 6. Как соединять с обновлёнными аудитами

Каждая запись в карте сессии должна подключаться к одной версии выпуска или конкретному source checkout (если установлена), actor/role и project context, а для tool leaf — к id, package version, descriptor digest и состоянию привязки. Не подменять отсутствие доказательств состоянием unavailable. Для неполных логов отдельная граница coverage.

Далее хранить раздельные факты:
- discovered: выдача prepare, schema, tools/list, прочитанный исходник; candidate card не считается invocation;
- invoked: реальное dispatch + return, включая ошибки и повторные вызовы; mention, пример текста, тест чужого механизма отдельно;
- signal: конкретный результат/отказ/классификация с входом и исходным указателем;
- subsequent action: последовательность по времени и объекту решения, причинность только при самостоятельном сравнении;
- manual operations: что действительно больше не нужно и какая ручная работа осталась. Пара без одинакового задания и меры не прогноз экономии.

Доступность, исчезновение ручной операции и доказанный перенос — разные вопросы. Не ставить новый обязательный логгер/gate или ручной счётчик ради заполнения сплошной матрицы. Сначала использовать сохранённые первичные записи в рамках доступа и публиковать только очищенный результат. Эта работа не меняла native историю, API, пакеты и Vision и не выполняла исторический CLI заново.

### Recovery/check boundary

Рабочий канон: Projects Home 8321a3a1, skill context-recovery d23c9464, Arc Loop 255c1b23; read-only audit source ownership, tracked manifests and docs. Источник доступности — Git, реальная установка/локальный runtime не исследовались этой частью работы. Не публикуются приватные транскрипты. Корневой индекс координируется одним автором синтеза.
