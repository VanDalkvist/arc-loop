# Arc 49 · Read-only проекция истории: ISA-дельта, выборки прогонов, сравнение и слои возможности

28.12.2026 · [Обещание и критерии](../../../.arc-loop/arcs/arc-000049/arc.json) · [Исследование-основание](../2026-12-27/run-analytics-and-capability-growth.md) · [План арки](../../../.arc-loop/arcs/arc-000049/loops/loop-000001/turns/turn-000001/plan.json) · [RAT: слепые вопросы](arc49-rat/questions.md) и [отдельный ключ оценщика](arc49-rat/key.md) · снимок `e39e47c`.

## Пробел и выбор

Предыдущее исследование показало, что нативная история уже содержит всё для ответов, но для каждого вопроса приходилось вручную соединять `vision show`, `arc show`, `vision compare`, планы, наблюдения, оценки, reviews и Git-порядок. Существующие команды отвечают по одному объекту или по закреплённой ISA одной арки; нет одной read-only проекции, которая сверяет две ISA-версии с цепочкой `review → assessment → Run → observation`, считает пять исходов выбранной выборки с явной целостностью и separates Git-публикацию назначения от фактической передачи.

Выбран минимальный вариант B из исследования: **read-only проекция native-записей** без новых записей, хранилища, событий, фонового сбора, копий сессий и повторного запуска измерений. Она переиспользует существующие модули семантики (`records`, `vision`, `inquiry`, `arc-outcome`, `review`) через read-only `Store` поверх точного Git-снимка или рабочего дерева. Альтернатива «существующего маршрута достаточно» проверяется RAT: если слепой читатель не сокращает ручные соединения или теряет точность, поставка новой команды должна быть отклонена или сужена.

## Что добавлено (кандидат)

Модуль `src/modules/history/` и тонкий CLI/MCP-адаптер `src/modules/cli/history.ts`, группа `history`:

- `history vision <from> <to> [--revision <commit>]` — дельта двух ISA-снимков: `added`, `archived` (с `wasConfirmed`), `changed` (условие или текст подтверждения; `confirmationCarried:false`), `confirmed` (с проверяемой цепочкой `verificationSource → criterionReview → arcAssessment → Run/observation/result` и явными integrity issues), `revoked`, `unchanged`, `open {count, ids}`, изменения активного/подтверждённого/milestone-знаменателя. Локальный `reached` арки и глобальное подтверждение ISA разведены.
- `history runs [--arcs a,b,...] [--revision <commit>]` — выборка назначений: `runs`, `checks`, пять исходов (`PASS/FAIL/INCONCLUSIVE/NOT_RUN/BLOCKED`), три статуса Run (`SATISFIED/FAILED/INCOMPLETE`), отрицательные и неполные Run, связанный план (`path`, `sha256`), цитирующие оценки (с `citations` и `criterionIds`), источники, `integrity {status, issues}`, `verified` отдельно от сырых counts, идентичности (`runsByAddress`, `checksByAddress`, `independentDeliveries`, `repeatedDeliveries`, `localCheckIds`, `assessmentCitations`).
- `history compare --before <arcs> --after <arcs> [--revision <commit>]` — сравнение двух выборок: counts/delta, Git-порядок публикации назначение vs наблюдение (`publishedBeforeObservation: n/m`, строгий предок/тот же коммит/unknown), явный `handoff: unknown` для native-записей, различия `comparability.contract` (критерии/выбранные договоры), `environment` (instrument/target/revision), `sample` (arcs/runs/checks), `withheld {causality, timeBenefit, confirmedQuality}`. При пустой выборке/пробелах `status: insufficient`, `delta: null`; при повреждении `status: issues`.
- `history case <arc> [--revision <commit>]` — обещание, сохранённая история оценок, связанные проектные ISC (через `reviews.reassessment`, те же статусы/выводы/probe/facts/missing/continuation, что `vision compare`), и раздельные слои возможности: `availability` (версия снимка, manifest-средства, default/project selection), `invocationOrContract` (выбранные measurement contracts, local assignments, dispatch/response, typed measurements — либо явно `not_recorded_in_native_records`), `observedApplication` (unknown без отдельного источника), `recipientResult` (recorded verdict + цитированные наблюдения), `transfer` (unknown; уроки-источники перечислены, но не считаются переносом).

Снимок читается без checkout и без записи: `--revision <commit>` использует `git ls-tree`/`git cat-file --batch` и read-only `SnapshotStore` с теми же canonical-проверками; рабочее дерево использует существующий `openStore`. `history` не импортирует и не вызывает обработчики инструментов/сенсоров; Git используется только для чтения объектов и истории путей.

### Явные границы и negative controls

- Изменённый/недостающий первичный факт: не-canonical JSON, несовпадение `planSha256`/`assignmentSha256`/`observationsSha256`, counts/failedIds/unresolvedIds/status с наблюдениями, отсутствие observations при result, отсутствие assignment/plan, исчезнувший result при цитирующей его оценке — выводится кодом issue; затронутый Run получает `state: INCONSISTENT` и не входит в `verified`. При повторном цитировании одного result разными критериями считается один Run/result, но видны `citations` и `criterionIds`.
- Одинаковые локальные `checkId` в разных Run — разные адреса `arc/loop/turn/run/check`; в полной выборке e39e47c 26 локальных ID на 353 адреса-проверки; повторов доставки нет, `independentDeliveries = 96`; если повтор появится, он считается один раз и перечисляется.
- `handoff`, `observedApplication`, `transfer` не выводятся из порядка публикации, свободного текста, наличия средств, `lessonRefs` или зелёных тестов. `unknown` остаётся unknown; `insufficient` не даёт delta и не заявляет причинность/время/качество.
- Read-only: тесты сверяют байты, inode и mtime всех записей до/после чтения; вывод не содержит абсолютного пути workspace; повторное чтение Git-снимка даёт тот же JSON.

## Проверенные факты кандидата (до RAT/независимой проверки)

Модульные тесты `node --test src/modules/history/history.test.ts` — 9/9 (включая реальный снимок `e39e47c` и fixture с отрицательными контролями):

| Проверка | Результат |
|---|---|
| v4→v5 | added 3 (`ISC-39,40,41`), archived 10 (из них confirmed 2: `ISC-11,13`), active 38→31, confirmed 8→6, unchanged conditions 28, open 25, changed/confirmed/revoked delta пусты |
| v30→v31 | active 46→46, confirmed 24→25, ровно `ISC-39`, proof `verified`: review-697808 → arc-000043 decision-000001 reached → turn-000003/run-000001 check-0004 PASS; open 21 |
| `runs` e39e47c | 96 Run / 353 checks; PASS 217 / FAIL 68 / INCONCLUSIVE 26 / NOT_RUN 41 / BLOCKED 1; 52 SATISFIED / 35 FAILED / 9 INCOMPLETE; 49 assessments, 219 ссылок → 56 различных result; integrity ok |
| `runs` 37–43,46 на e39e47c | 26 Run / 158 checks; PASS 98 / FAIL 22 / INCONCLUSIVE 10 / NOT_RUN 27 / BLOCKED 1; 14 SATISFIED / 9 FAILED / 3 INCOMPLETE; integrity ok |
| `compare` 41→43 на e39e47c | publication before observation 2/3 → 3/3; handoff unknown/unknown; contract changed (criteria 15 vs 18, onlyBefore 15/onlyAfter 18), environment changed (targets/revisions/instruments), sample changed (arcs, checks 15 vs 18); class related observational cases unequal tasks; causality/time/quality withheld |
| `case` 43 на e39e47c | reached сохранён; 5 links → 4 distinct ISC: confirm `ISC-39`, open `ISC-48,ISC-49,ISC-40`; открытые содержат текущий probe/threshold, факты и missing/continuation; availability `@arc-loop/harness-improvement` 0.1.1 shipped/bundled, default=false, not_connected; invocation/contract not_recorded; application/transfer unknown; recipient reached |
| `case` 40/46 на e39e47c | 40: одна оценка reached; 46: open→reached сохранены; linked criteria (40: 3 confirmed + 1 retained; 46: 6 retained); invocation not_recorded, application/transfer unknown |
| negative controls (fixture) | отсутствующий observations при result → `MISSING_OBSERVATIONS` + INCONSISTENT; изменённый outcome → `RESULT_COUNTS_MISMATCH`, `RESULT_STATUS_MISMATCH`, `OBSERVATIONS_DIGEST_MISMATCH`; изменённый result → `ASSESSMENT_EVIDENCE_MISMATCH`; удалённый assignment → `MISSING_ASSIGNMENT`; пустая выборка → `insufficient`, `delta:null`; `UNKNOWN_REVISION`/`INVALID_ARC_ID`/`EMPTY_ARC_SELECTION`; чтение не изменило файлы и не вывело абсолютный путь |

Это факты автора; независимая проверка и слепой RAT ещё не завершены на момент этого среза. CLI-адаптер подключён в composition root после освобождения слота arc44-max: полный `npm test` — **130/130**, `npm run check -- 49`, сборка `dist` и установка архива `arc-loop-0.39.0.tgz` sha256 `517e5fe83a86e22fa01c6260d58ad0d84f6c9f2b46b57a46a74d29b05396d4c5` (установленный бинарь 0.39.0, skill побайтно совпал, `history runs` 26/158 через установленный архив). CLI/MCP parity и read-only проверены в `history.test.ts`; версия 0.39.0, тег v0.39.0 и CHANGELOG — в этом же срезе.

## RAT и независимая проверка

Протокол RAT: [arc49-rat/questions.md](arc49-rat/questions.md) (слепой вход) и [arc49-rat/key.md](arc49-rat/key.md) (отдельный ключ оценщика). Свежий независимый читатель `independent-49-max` получает одинаковые входы (снимок `e39e47c`), сначала исходный штатный маршрут, затем кандидат; измеряются правильность ответов по ключу и число ручных соединений первичных источников, а также воспроизводимость/read-only/unknown controls. После RAT проводится независимая проверка кандидата, замечания исправляются новыми витками и перепроверяются. Статус и результаты — в следующих срезах и в итоговой оценке арки.
