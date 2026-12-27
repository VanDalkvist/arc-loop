# arc-000044 · Повторная независимая проверка кандидата 0.39.2 (independent-44-max)

Возврат получен от независимого не-автора `independent-44-max` для назначения `arc-000044/loop-000002/turn-000001/run-000002` (кандидат: code commit `2fad3ec`, tag `v0.39.2` = `1a5e98a`, архив `arc-loop-0.39.2.tgz` SHA-256 `e92e5039495ef2b89249919ce8d7ddba351cb31d5eb28429bb6ae35837b77f50`). Текст ниже сохранён без переписывания фактов; временные пути относятся к одноразовым каталогам проверяющего.

---

**id: arc-000044/loop-000002/turn-000001/run-000002** (independent-44-max, повторная проверка; только /tmp, репозиторий и `.arc-loop` не менял)

## Идентификация кандидата (проверено первично)
- Архив `/tmp/arc44-candidate-0.39.2/arc-loop-0.39.2.tgz`: SHA-256 `e92e5039495ef2b89249919ce8d7ddba351cb31d5eb28429bb6ae35837b77f50` — совпал; package version `0.39.2`.
- Код-коммит `2fad3ecb0a61ad1cae8410555c7c06a72573c9d9` (2026-12-28 02:31:21 +0300), тег `v0.39.2` → `1a5e98ab7a5a062b85e61e67e44b1d0bf8d9a8f8` (lightweight tag). `git diff 2fad3ec 1a5e98a` — 6 файлов: 5 `.arc-loop` (arc49 assessment/reviews/vision-000038/000039) + 1 строка docs; `src/`, `scripts/`, `package.json` не изменены.
- Воспроизводимость: `git archive v0.39.2` → `/tmp/arc44-review2/src`, `npm run build` → `dist` **побайтово идентичен** `dist` архива; в клоне на `v0.39.2` `npm pack --ignore-scripts` даёт тот же SHA-256 `e92e5039…` и тот же список файлов.
- `v0.39.2..HEAD` (4810c63): только добавления `.arc-loop` (runs arc44 loop-000002) и docs (раздел «Исправление по независимому возврату 0.38.0» + `arc44-verification/0.39.2/*`); кода нет. Утверждение «main впереди только docs/записями» подтвердилось.
- **Факт о снимке:** `/tmp/arc44-snapshot-0.39.2` **не из v0.39.2**, а из `2fad3ec` (см. «Противоречия» D-4). Я дополнительно собрал настоящий снимок tag v0.39.2 (`git archive v0.39.2` → `/tmp/arc44-review2/cold-tag`, с vision-000038/39) и проверил оба.

## Сводка
| check | outcome |
|---|---|
| check-0001 (D-1) | PASS |
| check-0002 (D-2) | PASS |
| check-0003 (поставка) | PASS |

**D-1 закрыт — подтверждаю. D-2 закрыта — подтверждаю.**

---

## check-0001 — PASS (D-1: явный отказ на неконсистентной истории, консистентные ответы и MCP не изменились)
**observed.** Своя фикстура C на установленном из архива 0.39.2 (`/tmp/arc44-review2/app`): v1 `decisions=["first decision text"]`, arc-000001 привязан к v1; `vision record` v2 (те же criteria, parent sha v1) с `decisions=["rewritten decision text"]` — принят (сырая запись, как и раньше; план сознательно не запрещает запись). Далее:
- `vision show --decision vision-000002/decisions/0` → exit 2, `VISION_DECISION_HISTORY_MISMATCH`;
- `vision show --decision vision-000001/decisions/0` → exit 2, `VISION_DECISION_HISTORY_MISMATCH`;
- `vision compare arc-000001` → exit 2, `VISION_DECISION_HISTORY_MISMATCH`;
- `arc show arc-000001` → exit 2, `VISION_DECISION_HISTORY_MISMATCH`;
- сырые `vision show vision-000001` / `vision show vision-000002` → exit 0, `decisions` = `["first decision text"]` / `["rewritten decision text"]`;
- MCP `vision_show {decision: "vision-000002/decisions/0"}` → `result.isError=true`, `_meta.error.code="VISION_DECISION_HISTORY_MISMATCH"`; MCP `vision_show {version:"vision-000002"}` → читаем без ошибки;
- дополнительно: `vision show --decision bad` → `INVALID_VISION_DECISION_ADDRESS`; `vision show --decision vision-000009/decisions/0` на неконсистентной истории → `VISION_DECISION_HISTORY_MISMATCH` (проверка истории раньше разрешения версии); `vision show --isc ISC-1` остаётся читаемым (lineage по критериям); `arc show arc-000002` без vision-привязки — читаем; отдельная проба «сокращение decisions» (v1 `[a,b]` → v2 `[a]`): `vision show --decision` → `VISION_DECISION_HISTORY_MISMATCH`, сырой `vision show` → `[a]`.
- Консистентный фикстур A (тот же сценарий, что в проверке 0.38.0): все 18 секций вывода (`appliedLessons, research, decisionsSincePin, lineageISC1/10/2/3, decisionOrigin, decisionLater, errors, compare, prepare, preparePlanningHasLesson, absent, malformed, mcpEqual, unchanged, reads`) **deep-equal** выводу 0.38.0; MCP-ответы равны CLI; 12 файлов `.arc-loop` не изменены чтениями.
- Реальный снимок: `arc show 24/37`, `vision compare 44`, `vision show --isc 44/42/19/28`, `vision show --decision vision-000009/decisions/20` — **byte-identical** выводам 0.38.0; `arc show 44` отличается только новыми записями (runs run-000001/000002 у loop-000001, появившийся loop-000002 и `orientation.unassessedFacts`), все прежние поля равны. Снимок 1177 файлов не изменён после всех чтений.
- Настоящий tag-снимок (39 версий Vision): все чтения консистентны; `decision` 24/52/53 канонизируются верно (`vision-000037/decisions/24 → vision-000010/decisions/24`, `vision-000039/decisions/52 → vision-000038/decisions/52`, `…/53 → vision-000039/decisions/53`), `decisionsSincePin` арки 44 = 30 (добавились `vision-000038/decisions/52`, `vision-000039/decisions/53`); манифест снимка не изменился.
**evidence.** Скрипты/выводы: `/tmp/arc44-review2/probe/run.mjs`, `/tmp/arc44-review2/probe-out/probe-out.json` (`inconsistent`, сравнение с `/tmp/arc44-review/probe-out/probe-out.json`), `/tmp/arc44-review2/cold-out/*` (show44/24/37, compare44, isc*, dec20, манифесты before/after, tag-*), исходник v0.39.2 `src/modules/vision/index.ts` (`assertDecisionHistory` в `decisionsSince` и `decision`).
**limits.** `vision record` по-прежнему принимает переписанные decisions (так и задумано альтернативой плана); `vision show --isc`/сырой `vision show <version>` на неконсистентной истории читаемы — отказ только у адресных выводов (`--decision`, compare, `arc show` с vision-привязкой). На неконсистентной истории неизвестная версия в адресе даёт `VISION_DECISION_HISTORY_MISMATCH` вместо `UNKNOWN_VISION_VERSION` (явный отказ, не догадка).

## check-0002 — PASS (D-2: формулировка совпадает с поведением; обещание/критерии/старые записи не переписаны)
**observed.** В теге v0.39.2 (строка 19 `docs/research/2026-12-28/arc44-provenance-and-research.md`) теперь: «Применённый ориентир доступен в `arc show` и полностью в `memory show <lesson>`; при постановке `prepare --moment planning` даёт компактный индекс (heading/`appliesWhen`), а при приёмке его читают через `arc show` / `memory show`. Запись `arc assess` и `vision compare` не повторяют `appliedLessons`.» Сверка с установленным 0.39.2:
- `arc show arc-000044`: `appliedLessons` есть (lesson-000016, 000003, 000017, 000011; у loop-000002 — lesson-000004, 000016);
- `memory show lesson-000016`: keys `schemaVersion, lessonId, statement, appliesWhen, reconsiderWhen, source, archived` (полный урок);
- `prepare --moment planning`: элемент lesson-000016 имеет keys `id, heading, headingSource, appliesWhen, moments, momentMatch, reason` — без `statement`/`source`/`reconsiderWhen` (компактный индекс);
- `arc assess` (фикстур, reached): keys `schemaVersion, arcId, decisionId, verdict, summary, evidence, cta` — `appliedLessons` отсутствует;
- `vision compare arc-000001`: keys `arcId, binding, pinned, current, contributions, distinct, decisionsSincePin, reassessment` — `appliedLessons` отсутствует.
- Неизменность: `arc-000044/arc.json` sha256 `73044c21…` одинаков в v0.38.0/2fad3ec/v0.39.2 (blob `02ece5ed…`), idealState и criteria те же; `loop-000001/loop.json` (`0e84c6fa…`) и `plan.json` (`756bb997…`, planSha256 `692e2ab2…` в `arc show`) не менялись; `run-000001/observations.json` (`e531a091…`, коммит a681e32) и `run-000002/observations.json` (`4dd9aebe…`, коммит c983c3b) — по одному коммиту, блобы совпадают с v0.39.2; `git diff --diff-filter=MD v0.38.0 v0.39.2 -- .arc-loop` пуст (все 26 изменений — добавления); новый `loop-000002/plan.json` — новый объект (sha `f6a5e008…` совпадает с байтами и `planSha256` в `arc show`), `loop.json.arcSha256=73044c21…`.
**evidence.** `/tmp/arc44-review2/exp-tag/docs/research/2026-12-28/arc44-provenance-and-research.md:19`; `/tmp/arc44-review2/cold-out/tag-show44.json`, `prepare-planning.json`, `mem16.json`; `/tmp/arc44-review2/probe-out/assess.json`, `compare.json`; `git diff --diff-filter=MD v0.38.0 v0.39.2 -- .arc-loop`; `git log` по файлам arc-000044.
**limits.** Раздел «Исправление по независимому возврату 0.38.0» и `arc44-verification/0.39.2/*` в тег не входят — они на main (4810c63), как и в 0.38.0; в теге есть именно исправленная рабочая строка. «Итоговый ответ» исполнителя как текст я не видел — сверял документ и фактическое поведение.

## check-0003 — PASS (поставка 0.39.2, установка, проба, регрессии, сохранность прежних observations)
**observed.**
- `npm run check -- 44` в клоне на v0.39.2 — проходит (перечисляет планы loop-000001 и loop-000002; совпадает с author check.txt).
- `npm run build` — проходит; `dist` == архив; `npm pack --ignore-scripts` == SHA-256 архива.
- `npm test` в чистом извлечении тега: **131 тест, 124 pass, 0 fail, 7 skip**; все 7 skip — git-зависимые тесты в `src/modules/history/history.test.ts` (без `.git`); в клоне с `.git` `node --test src/modules/history/history.test.ts` → 11/11 pass (124+7=131). Авторский `test.txt` — 131/131 pass.
- Чистая установка архива в ` /tmp/arc44-review2/app` (12 пакетов; npm заблокировал только `prepare`, dist в архиве) → `--version 0.39.2`.
- Авторская приёмочная проба (из клона v0.39.2) с предоставленным снимком — **EXIT 0**, report: все кейсы true, включая `inconsistentDecisionHistory {decisionReadRefused:true, compareRefused:true, rawSnapshotReadable:true}`, history arc44 decisionsSincePin 28; **и с настоящим снимком tag v0.39.2 — EXIT 0** (decisionsSincePin 30).
- Регрессии 0.38.0-функций: полный набор тестов (включая оба intent-transfer теста — старый и новый, плюс history/CLI/MCP) проходит; на обоих снимках работают `arc show`, `vision show`, `vision show --isc/--decision`, `vision compare`, `prepare --isc/--moment`, `memory show`, MCP; `arc show 24/37/44`, `vision compare 44`, `isc*`, `dec20` идентичны 0.38.0 на идентичной истории (см. check-0001).
- Прежние observations run-000001/run-000002 loop-000001 сохранены (блобы совпадают с первым коммитом и v0.39.2); `.arc-loop` 0.38.0→0.39.2 — 26 добавлений, 0 M/D; `v0.39.2..HEAD` — только docs/records, кода нет.
**evidence.** `/tmp/arc44-review2/clone` (check/build/pack/history test), `/tmp/arc44-review2/src` (npm test → `/tmp/arc44-review2/test-run.txt`), `/tmp/arc44-review2/acc1.txt`, `acc2.txt`, reports `…/arc44-installed-DGegCJ/report.json` (предоставленный снимок) и `…/arc44-installed-52i2Jk/report.json` (tag-true), `/tmp/arc44-review2/dist-diff.txt` (пусто), `/tmp/arc44-review2/pack/*.tgz`.
**limits.** Полный `npm test` в клоне с `.git` не повторял (в извлечении 124 pass + 7 git-skip, все 7 закрыты прогоном history.test.ts в клоне = 131); посимвольного сравнения с 0.38.0-бинарём нет — регрессии подтверждены тестами и сравнением выдач.

---

## Закрытие D-1 / D-2
- **D-1 — ЗАКРЫТА.** На неконсистентной истории `decisions` `vision show --decision` (на оба адреса), `vision compare` и `arc show` явно отказывают `VISION_DECISION_HISTORY_MISMATCH`, в т.ч. через MCP; сырой `vision show <version>` остаётся читаемым; сокращение/дополнение/переписывание decisions ловится общей `assertDecisionHistory`. На консистентной истории (валидный фикстур и оба снимка) ответы `--decision/--isc`, `compare`, `arc show`, `prepare`, MCP не изменились против 0.38.0 (deep-equal там, где история совпадает).
- **D-2 — ЗАКРЫТА.** Исправленная формулировка в теге точно соответствует измеренному поведению: `appliedLessons` — в `arc show`; полный урок — в `memory show`; `prepare --moment` — компактный индекс (heading/`appliesWhen`); `arc assess` и `vision compare` `appliedLessons` не повторяют.

## Противоречия/дефекты
- **D-4 (новое, артефакт/описание, не поведение продукта).** `/tmp/arc44-snapshot-0.39.2` заявлен «извлечён из v0.39.2», но фактически совпадает с деревом `2fad3ec` (код-коммит) и **не содержит** добавлений `1a5e98a`: нет `vision-000038`, `vision-000039`, `arc-000049/assessments`, `vision/reviews/review-106542|737790`; `docs/research/2026-12-28/arc49-history-projection.md` отличается. Из-за этого author `acceptance-report.json` показывает `decisionsSincePin: 28`, тогда как на настоящем снимке v0.39.2 — 30. На 0.39.2 это не влияет: я прогнал чтения и приёмочную пробу на снимке, собранном из `git archive v0.39.2` — всё консистентно и EXIT 0. Рекомендация: переименовать/пересобрать снимок или уточнить его происхождение (2fad3ec).
- **D-5 (замечание о провенансе).** `docs/research/2026-12-28/arc44-verification/0.39.2/*` и раздел «Исправление по независимому возврату 0.38.0» в `arc44-provenance-and-research.md` лежат на main (4810c63), не в теге v0.39.2; в теге — исправленная строка про `appliedLessons`. Так же было с доказательствами 0.38.0 (после тега).
- Остаточных дефектов D-1/D-2 не обнаружено. Наблюдение: `vision show --isc` и сырой `vision show <version>` на неконсистентной истории читаемы (lineage опирается на неизменяемые criteria; отказ требуемых планом адресных путей реализован). Новых контрпримеров к 0.38.0-функциям и к фиксу не нашёл.

## Что осталось неизвестным / границы
- Не проводил слепую пробу нового агента — только механическая проверка установленного CLI/MCP и первичных записей.
- Полный набор 131 тест в клоне с `.git` не перезапускал (закрыто: 124 pass в извлечении + 11/11 history.test.ts в клоне; авторский test.txt 131/131).
- Не видел «итоговый ответ» исполнителя как отдельный текст (кроме документа и брифа) — сверял документ/поведение.
- Сторонние пакеты/навыки не устанавливал; ставил только сам архив 0.39.2 и его lockfile-зависимости в /tmp; репозиторий и `.arc-loop` не менял.
