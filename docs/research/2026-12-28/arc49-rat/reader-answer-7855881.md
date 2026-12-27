# Arc 49 RAT · слепой ответ независимого читателя independent-49-max (кандидат 7855881 / 0.39.0)

Получен через прямой `send(wait:true)` 28.12.2026 после сохранения назначения run-000002. Читатель не открывал `key.md` и `arc49-history-projection.md` до ответа (подтверждено его сообщением и отсутствием ссылок на ключ в ответе).

---

# Маршрут A (исходный штатный, снимок e39e47c, Arc Loop 0.36.4)

## A1. ISA v4→v5
Источники: `.arc-loop/vision/versions/vision-000004/vision.json` (sha256 `d542451f…`) и `.arc-loop/vision/versions/vision-000005/vision.json` (sha256 `7f999d85…`).

- **До:** 38 активных условий, подтверждено 8 (`ISC-8…15`), открыто 30, прогресс 8/38.
- **После:** 41 запись в файле, из них 10 архивных, **31 активное**, подтверждено **6** (`ISC-8, 9, 10, 12, 14, 15`), открыто **25**, прогресс 6/31.
- **Добавлено 3:** `ISC-39`, `ISC-40`, `ISC-41` (подтверждения нет ни у одного).
- **Архивировано 10:** `ISC-11, 13, 19, 20, 24, 32, 33, 34, 36, 38`; у каждого поле `archive.reason`.
- **Ранее подтверждённых среди архивных — 2:** `ISC-11`, `ISC-13`; их старые `verification` сохранены, но из активного счёта исключены. Старые подтверждения не отменены задним числом.
- **Изменено текстов/проб существующих условий — 0** (у 10 только добавлено поле архива); **подтверждено заново — 0**, **отозвано — 0**.
- Старый зачёт на добавленные/изменённые условия **не переносится**; у `ISC-39–41` подтверждения нет, архивные `ISC-11,13` в активные 6 не входят. Это же в решениях v5: «архивированы … по индивидуальным причинам; старые подтверждения не отменены задним числом» и «архивные 11 и 13 не входят в активный счёт».

## A2. ISA v30→v31
Источники: `.arc-loop/vision/versions/vision-000030/vision.json` (sha `edaa6ae8…`) и `vision-000031/vision.json` (sha `ec6bb359…`).

- Активных условий **46 до и 46 после** (в обоих файлах 56 записей, 10 архивных), подтверждено 24→25, прогресс 24/46→25/46, рубеж 6/6 без изменений.
- Новое подтверждение получило **только `ISC-39`**:
  - review: `.arc-loop/vision/reviews/review-697808/criterionReview.json` — `outcome: confirm`, `sequence: 49`, `visionCriterionId: ISC-39`, `visionBase: vision-000030`, `facts`: `check-0004`, `criterionId: ISC-4`, `loop-000001`, `turn-000003`, `run-000001`, `resultSha256: 69ecd142…`.
  - assessment: `.arc-loop/arcs/arc-000043/assessments/decision-000001/arcAssessment.json` — `verdict: reached`, в `evidence` есть `check-0004` того же Run.
  - Run: `.arc-loop/arcs/arc-000043/loops/loop-000001/turns/turn-000003/runs/run-000001/{assignment.json,result.json,observations.json}` — `SATISFIED`, 6/6 PASS; `check-0004` PASS: независимый исполнитель усилил `scripts/check-send.mjs` (5 тестов), отдельно проверен `product/outbox.json` (1198 символов, совпадает с `weekly-report.md`), состав 7 соединений и harness 0.1.1 не менялись.
  - Plan Run: `.arc-loop/arcs/arc-000043/loops/loop-000001/turns/turn-000003/plan.json`.
  - Первичные материалы из evidence: `docs/research/2026-12-27/harness-improvement-independent-probe.md`, `docs/research/2026-12-27/arc43-independent-probe/arc-records/…`.
- **Локальный `reached` ≠ глобальное подтверждение ISA:** локальная оценка арки 43 (`decision-000001`, `reached`) — отдельная запись; глобальный зачёт появился только из отдельного `vision review` `review-697808` с `outcome: confirm` и записан в `vision-000031` как `verification` + `verificationSource`.

## A3. Полная выборка снимка e39e47c
- **96 Run-назначений** (`assignment.json` = 96), **353 проверки**.
- Исходы: **PASS 217, FAIL 68, INCONCLUSIVE 26, NOT_RUN 41, BLOCKED 1**.
- Статусы Run: **SATISFIED 52, FAILED 35, INCOMPLETE 9** (то есть отрицательных FAILED 35, неполных INCOMPLETE 9; суммарно `negativeRuns` 44, если считать оба вида).
- Пример FAILED Run: **`arc-000001/loop-000001/turn-000001/run-000001`**
  - путь: `.arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/runs/run-000001/`
  - связанный план: `.arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/plan.json` (3 check-критерия)
  - результат и наблюдения: `.arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/runs/run-000001/result.json` и `.../observations.json` — `FAILED`, 3 FAIL (`check-0001`, `check-0002`, `check-0003`), `resultSha256 f9ff02f7…`.
  - **цитируется оценкой:** да, `.arc-loop/arcs/arc-000001/assessments/decision-000001/arcAssessment.json`, `verdict: open`, все три ссылки ведут на этот Run/resultSha.
- **Учёт повторов и совпадающих ID:** 49 оценок дают 219 evidence-ссылок на **56 различных Run / 56 distinct resultSha** (186 различных адресов `run/checkId`, если считать и повторы цитирования одной проверки). Повторное цитирование одного результата не создаёт новый Run/result. `checkId` локален для Run: по всему снимку всего **26 различных литеральных `checkId` при 353 вхождениях**; одинаковые `check-0001` из разных Run считаются разными проверками по адресу `arc/loop/turn/run/checkId`. Внутри одного Run дублей `checkId` нет.

## A4. Выборка арок 37–43,46 на e39e47c
- **26 Run, 158 проверок** (все Run этих 8 арок).
- Исходы: **PASS 98, FAIL 22, INCONCLUSIVE 10, NOT_RUN 27, BLOCKED 1**.
- Статусы Run: **SATISFIED 14, FAILED 9, INCOMPLETE 3**.
- Отличие по составу от полной: в полной выборке 35 арок с Run; подвыборка — 8 явно выбранных арок (37,38,39,40,41,42,43,46), 26/96 Run (27,1%) и 158/353 проверок (44,8%), в среднем 6,08 проверки на Run против 3,68 в полной; в ней все статусы и исходы, включая единственный BLOCKED (арка 38); остальные 27 арок исключены. Это целевая выборка, а не случайная/сопоставимая и не рейтинг качества.

## A5. Сравнение 41→43
- **Опубликованы в Git раньше наблюдений: 41 — 2/3, 43 — 3/3.**
  - 41: turn-1 assignment+observations в одном коммите `5842398` (не раньше); turn-2 `f8f8f1e`→`2568c39`; turn-3 `015a4b2`→`2631d46`.
  - 43: turn-1 `dafcf98`→`9b586da`; turn-2 `c477887`→`5ed782d`; turn-3 `e4ef243`→`851c35f`.
- **Native-записи** содержат assignment/result/observations/assessment, описания «независимое ревью» и его находки, но **не содержат самого факта передачи полного адреса ревьюеру** и не доказывают его получения. **Только отдельный источник** `docs/research/2026-12-27/arc-43-session-comparative-audit.md` (журнал сессии) устанавливает: полный адрес в фактическом поручении ревьюеру — **43: 3/3, 41: 0/3**; 43: 3/3 назначений опубликованы до соответствующих формальных ревью (в 41 — 1/3), а также фактическую передачу, задержки доставки и восстановление после `INSTRUMENT_MISMATCH`.
- **Различия контракта, среды, выборки:** 41 — 0.35.x, уроки/`experience-guide`/моменты памяти, 3 Run/15 проверок (10 PASS, 3 FAIL, 2 INCONCLUSIVE; SATISFIED 1, FAILED 2); 43 — 0.36.x, `@arc-loop/harness-improvement` Guide/Sensor и моменты, 3 Run/18 проверок (10 PASS, 4 FAIL, 4 INCONCLUSIVE; SATISFIED 1, FAILED 2). Разные цели/критерии, ревизии, инструменты, даты, сессии/участники и объём требований; аудит прямо называет это расширением целевой выборки, не рейтингом моделей.
- **Нельзя утверждать:** причинность («харнесс вызвал правильный выбор», перенос улучшения, «контроль с уроком без урока»); выигрыш по времени (разница ~19,5 мин между 96 мин 29 с и 76 мин 56 с — не доказательство ускорения; разные объём/среда/ревью); подтверждённое качество (зелёные тесты, 208/208 пар вызовов, один trace, записанные исходы не являются оценкой качества; не доказаны внешняя доставка, предотвращение следующего пропуска, независимый повтор без address, отсутствие незакоммиченных изменений).

## A6. Арка 39
- **Да, оба Run — 4/4 PASS:** `run-000001` и `run-000002`, оба `SATISFIED`, `PASS 4 / FAIL 0 / INCONCLUSIVE 0 / NOT_RUN 0 / BLOCKED 0`.
- **Отрицательный факт за зелёными проверками:** `transport.test.ts` при нагрузке дважды упирался в таймаут 60s (в Run 1: `npm test` 87/89 с двумя таймаутами 60s при `concurrency=3`; отдельно `transport.test.ts` прошёл 30,3s; в Run 2 зафиксировано «широкий набор 78/78», отдельный `transport.test.ts` 1/1 30,3s после прежних таймаутов, «таймауты сохранены как неблагоприятный факт»). Зафиксировано в `.arc-loop/arcs/arc-000039/loops/loop-000001/turns/turn-000001/runs/run-000001/observations.json` (`check-0004`), `.../run-000002/observations.json` (`check-0004`) и в summary `.arc-loop/arcs/arc-000039/assessments/decision-000001/arcAssessment.json` («Неблагоприятное: transport.test.ts при нагрузке дважды упирался в 60s, отдельно прошёл 30.3s»). Также сохранены: Run 1 как историческое наблюдение 0.33.0 с найденными ранее дефектами (export selection, затем require helper), и явная запись, что измерение Run 2 (16:37–16:38 MSK) было выполнено **до** его назначения.
- **Смысл для качества:** 4/4 относятся к заявленным критериям/проверенной ревизии; они не отменяют таймауты/нестабильность и не позволяют говорить о полной чистоте набора тестов или переносе на другое окружение.
- **Назначение раньше наблюдений? Нет, 0/2:** оба assignment лежат в тех же коммитах, что и наблюдения (`b3681cc` для run-1, `e88a456` для run-2); для run-2 в записи прямо указано, что замер выполнен до назначения.

## A7. Случай 43
- **Локальный итог:** `.arc-loop/arcs/arc-000043/assessments/decision-000001/arcAssessment.json` — `verdict: reached`; финальный Run `turn-000003/run-000001` — `SATISFIED`, 6/6 PASS. Границы одной пробы: логи входов Guide/Sensor не сохранены, внешняя доставка и перенос не проверялись, случай лишнего средства подтверждён авторской пробой/приёмкой.
- **Связанные проектные условия (на e39e47c):** 5 связей → 4 различных ISC: **подтверждено 1 — `ISC-39`** (`review-697808`); **открыто 3 — `ISC-48`, `ISC-49`, `ISC-40`** (`review-832150`, `review-655538`, `review-829088`).
- **ISC-48:** действующая проба — manual: «Дать одинаковый дефект в двух средах: сигнал отсутствует либо виден только после выдачи»; порог — «Во втором случае исправляется момент обратной связи, а не добавляется дублирующая проверка»; tool — «Состояние средства и решение до передачи».
  - Процитированные факты: `check-0001` PASS (поверхности/контекстные действия 0.36.2, CTA после FAILED/SATISFIED, prepare moments, disable/enable/history), `check-0006` PASS (тег v0.36.2, архив, 108/108, приёмка, harness 0.1.1, блокеров нет), `check-0002` PASS (Sensor сопоставляет `observations[].evidence` без address: `repeat_delivery`, `sameEvidence:true`, различает `similar_symptom`/`new_independent_case`, отклоняет пробельные поля, причину/системное ограничение оставляет unknown).
  - Недостающая проба/продолжение (`review-832150`): **missing** — «Two comparable environments with the same defect, absent signal versus late signal, and observed changed moment of delivery in the latter»; **continuation** — «Use a naturally appropriate comparable case with the two settings and observe the agent's decision and delivery before handoff; do not claim new evidence from setup alone».
- **Разделение слоёв 43:**
  - доступность: подтверждена установленная 0.36.2, `@arc-loop/harness-improvement 0.1.1`, 7 соединений, поверхности `prepare --moment`/CTA; это только доступность;
  - выбранный договор/вызов: в native-записях нет структурированных записей выбора typed measurement contract/dispatch/response; логи входов Guide/Sensor не сохранены (отдельный аудит-документ по журналу добавляет факт вызовов у одного потребителя);
  - наблюдаемое применение: в observations PASS есть текст о том, что независимый исполнитель усилил проверку в той же арке (5 тестов отклоняют пустое/усечённое тело и отсутствие sent, принимают полное), но это free-text наблюдение, не сохранённый native trace входа/выхода;
  - результат у получателя: отдельно проверено `product/outbox.json` — 1198 символов, совпадает с `weekly-report.md`; подтверждено в этой одной пробе, не во внешней доставке;
  - перенос: **unknown** — перенос на другую работу/частоту не проверялись, `review-697808` прямо говорит «no claim of cross-project causal transfer»; урок сохранён как переносимое изменение выбора, а не доказанный перенос. Отдельный аудит уточняет, что Sensor распознал повтор по адресу (`sameEvidence=false`), поэтому это не подтверждает независимый повтор без адреса.
- **Количество инструментов и зелёные тесты не засчитываются вместо этих результатов:** 7 соединений и 108/108 показывают доступность/регрессию, но не вызов, применение, результат получателя или перенос; поэтому `ISC-48/49/40` оставлены open, несмотря на зелёные проверки.

## A8. Случаи 40 и 46
- **Арка 40:**
  - сохранённая история оценок: одна запись `decision-000001` → **reached** (до неё в истории остались 2 FAILED Run и затем SATISFIED Run; отрицательные Run не удалены);
  - локальный результат: reached, 7 evidence-ссылок; summary прямо ограничивает вывод: не утверждается универсальность смыслового поиска, автономный запуск, новые полномочия, устранение формулировки арки или глобальный зачёт ISA; два старых отрицательных Run сохранены;
  - слои: availability — recorded (снимок e39e47c, 0.36.4; см. ниже); invocation/contract — в native-записях структурированные записи выбора договора/вызова отсутствуют; observed application — unknown (free-text observations); recipient result — recorded: локальная оценка `reached`; transfer — unknown;
  - сохранённые проектные условия: 3 confirmed (`ISC-23`, `ISC-52`, `ISC-41`) и 1 retained (`ISC-8`).
- **Арка 46:**
  - сохранённая история оценок по порядку: **`decision-000001` — `open`** (0.30.0 исправил пустой confirm и поздний результат, поведенческая приёмка ожидает), затем **`decision-000002` — `reached`** (8 локальных критериев поддержаны независимым историческим повтором, обычной/ограниченной приёмкой, негативными/прерванными контролями, установленным CLI/MCP);
  - локальный результат: reached; предшествующие FAILED/INCOMPLETE Run и первая open-оценка сохранены; в summary: нет автоматического подтверждения ISA, нет утверждения обо всех будущих операторах, повтор observations не повторяет измерение, batch writes не поддержаны доказательством необходимости;
  - слои: availability — recorded; invocation/contract — not recorded в native-записях; observed application — unknown; recipient result — recorded: `decision-000002` reached (12 evidence-ссылок); transfer — unknown;
  - связанные условия: 8 связей → 6 различных ISC (`ISC-52`, `12`, `45`, `41`, `14`, `37`) — все retained.
- **Что показывает availability (одинаково для обеих арок, т.к. это свойство снимка):** снимок `e39e47c`, пакет `arc-loop` **0.36.4**; в `bundleDependencies` 6 пакетов; проект `arc-loop.tools.json` отсутствует, поэтому действуют defaults: активны по умолчанию `@arc-loop/release-evidence 0.2.1` (guide/sensor/gate) и `@arc-loop/isa-quality 0.1.0` (guide/sensor); `effect-quality 0.2.2`, `experience-guide 0.1.0`, `harness-improvement 0.1.1`, `outcome-review 0.1.0` — bundled, но not_connected. Это **только декларация доступности**, не вызов, не применение, не результат получателя и не перенос; число инструментов не является оценкой возможности.
  - Примечание по маршруту A: `prepare --all-tools` в base worktree показал для `release-evidence` 0.2.2 из-за симлинка `node_modules` на текущий рабочий репозиторий; собственный `src/tools/release-evidence/package.json` снимка e39e47c говорит **0.2.1** (и это подтвердил `history case` кандидата по Git-снимку).
- **Что именно неизвестно:** invocation/contract (отсутствие в native-записях — не доказательство, что вызова не было вне записей), observed application, transfer; recipient result — только записанная локальная оценка, не независимая истина, не глобальный ISA и не рейтинг качества.

## A9. Испорченный/недостающий факт (маршрут A)
- Сравнение `diff -qr base/.arc-loop tampered/.arc-loop` (612 файлов против 613):
  1. **Отсутствует** `.../arc-000038/loops/loop-000002/turns/turn-000001/runs/run-000004/observations.json` (result.json остался, заявляет SATISFIED 4 PASS и `observationsSha256 f183af83…`).
  2. **Изменён** `.../arc-000040/loops/loop-000001/turns/turn-000001/runs/run-000002/assignment.json`: `instrument.sourceSha256` `fe6d26f6…` → `ffff…ffff`; SHA файла стал `9a8826ce…`, тогда как в result.json `assignmentSha256` остался `b9a82911…`.
  3. **Изменён** `.../arc-000041/loops/loop-000001/turns/turn-000003/runs/run-000001/observations.json`: `check-0001` переписан с `PASS` на `FAIL`, `evidence` → `fixture:tampered`, `observed` → `TAMPERED`; SHA наблюдений `a5a18596…` → `afa36296…`, тогда как result.json хранит `observationsSha256 a5a18596…` и SATISFIED/5 PASS.
- **Явное обнаружение baseline:** запуск `arc show` из tampered-cwd:
  - `arc-000038` → `ENOENT` на отсутствующий `observations.json`;
  - `arc-000040` → `RESULT_MISMATCH`;
  - `arc-000041` → `RESULT_MISMATCH`.
- **Почему отсутствующее/неизвестное не становится подтверждением:** result.json arc-38 заявляет 4 PASS, но первичные observations отсутствуют, `arc show` падает с ENOENT, поэтому 4 PASS нельзя проверить; это unknown/недоступность, а не зачёт. Аналогично переписанные файлы дают mismatch с записанными SHA и явный отказ чтения.
- **Изменённый измеритель/контракт vs изменённая выборка:** arc-40 — изменён сам **измеритель/контракт** (fingerprint `instrument.sourceSha256` в assignment), что ломает привязку assignment↔observations↔result; arc-41 — изменена **выборка наблюдений** (один исход проверки и evidence), что ломает digest observations и расходится со статусом/счётчиками result; arc-38 — **пропущена выборка целиком**. Это разные слои порчи, хотя обе правки дают integrity-ошибку.

## A10. Воспроизводимость и границы (A)
- Снимок e39e47c статичен; все команды A были read-only, писали только в `/tmp` вне репозиториев; `git status` base остался с единственным ранее существовавшим `?? node_modules`. Никаких измерений/запусков processing A не выполнял.
- Полноценная проверка повторного чтения кандидата — в маршруте B ниже.

---

# Команды и ручные соединения маршрута A

Основные команды (сгруппированно; все read-only):
```bash
cd /tmp/arc49-rat/base-e39e47c
git rev-parse HEAD; git status --short; node -p "require('./package.json').version"
find .arc-loop -maxdepth 3 -type f | sort
node src/composition/arc-loop.ts --help
node src/composition/arc-loop.ts vision --help / vision show --help / vision compare --help / arc --help
node src/composition/arc-loop.ts vision show vision-000004 --json > /tmp/arc49a-v4.json
node src/composition/arc-loop.ts vision show vision-000005 --json > /tmp/arc49a-v5.json
node src/composition/arc-loop.ts vision show vision-000030 --json > /tmp/arc49a-v30.json
node src/composition/arc-loop.ts vision show vision-000031 --json > /tmp/arc49a-v31.json
#  локальные node-скрипты diff/parse для v4-v5, v30-v31, criteria/decisions
cat .arc-loop/vision/reviews/review-697808/criterionReview.json
cat .arc-loop/arcs/arc-000043/assessments/decision-000001/arcAssessment.json
find .arc-loop -name assignment.json | wc -l; find .arc-loop -name plan.json | wc -l
#  node-скрипты по всем .arc-loop/arcs: 96 Run, 353 check, исходы/статусы, цитирования, dedupe, выборка 37–43,46
cat .arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/plan.json
cat .arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/runs/run-000001/{result.json,observations.json}
cat .arc-loop/arcs/arc-000001/assessments/decision-000001/arcAssessment.json
#  read: docs/research/2026-12-27/arc-43-session-comparative-audit.md
git log --reverse --format='%h %cI %s' --name-only -- .arc-loop/arcs/arc-000041
git log --reverse --format='%h %cI %s' --name-only -- .arc-loop/arcs/arc-000043
#  node-скрипт по планам/назначениям/наблюдениям/результатам 41 и 43; grep handoff
git log --reverse --format='%h %cI %s' --name-only -- .arc-loop/arcs/arc-000039
#  node-скрипт по арке 39: планы, 2 Run, оценки, назначения
node src/composition/arc-loop.ts vision compare arc-000043 --json > /tmp/arc49a-compare43.json
#  node-скрипт по assessments 40 и 46; планам и Run 40 и 46
grep -RIn -E 'availability|доступност|invocation|transfer' docs/research/... .arc-loop/arcs/arc-000040 .arc-loop/arcs/arc-000046
node src/composition/arc-loop.ts prepare --json > /tmp/arc49a-prepare.json
node src/composition/arc-loop.ts prepare --all-tools --json > /tmp/arc49a-prepare-tools.json
#  read: docs/research/2026-12-27/arc-46-product-default-review.md, arc-46-independent-review.md
diff -qr base-e39e47c/.arc-loop tampered-e39e47c/.arc-loop
diff -u .../arc-000040/.../assignment.json tampered/...
diff -u .../arc-000041/.../observations.json tampered/...
shasum -a 256 ... (затронутые файлы и base-версии)
cd /tmp/arc49-rat/tampered-e39e47c && \
  node /tmp/arc49-rat/base-e39e47c/src/composition/arc-loop.ts arc show arc-000038 --json
  ... arc-000040 --json; ... arc-000041 --json
git log --reverse --format='%h %cI %s' --name-only -- .arc-loop/arcs/arc-000046/assessments
node -e "...package.json + src/tools/*/package.json..."
```

**Числа A:**
- **Ручных соединений — 18** (сопоставление v4↔v5; v30↔v31; review→assessment→Run→observations; цитирование Run оценкой; сводки и корреляции по 96 Run; сверка 41/43 с Git и отдельным аудитом; связка 39 Run↔оценка↔неблагоприятный факт; 43/40/46 linked ISC↔assessments↔Run; сверка tampered с base и хэшами; и т.п.).
- **Точечно открыто/прочитано первичных файлов сверх вывода готовой команды — 27** (ключевые: 4 vision JSON, `review-697808`, 3 `arcAssessment` 43/1/39, `arc-000043/arc.json`, result/observations Run 43 turn-3, plan/result/observations Run 1 arc-1, arc-39 arc.json/plan/assessment + Run-файлы, assessments 40/46, 2 docs-46, tampered/base затронутые файлы, audit doc).
- Сверх этого **программные агрегатные проходы** прочитали 96 `result.json`, 96 `observations.json`, 49 `arcAssessment.json`, а также планы/назначения нужных арок; это отдельные самодельные сводки, а не готовая команда Bar.

---

# Маршрут B (кандидат 0.39.0, commit 7855881, tag v0.39.0)

Все команды — из `/tmp/arc49-rat/candidate-7855881` с `--json`, для снимка — `--revision e39e47c` (source в каждом ответе: `kind: git`, полный `revision: e39e47cc114756ab3b618062271d262373e365bf`, `readOnly: true`).

## B1. ISA v4→v5
`history vision vision-000004 vision-000005 --revision e39e47c --json`:
- `from`: active 38, confirmed 8; `to`: active 31, confirmed 6; denominators active delta -7, confirmed delta -2; milestone 0/3→0/3.
- `delta.added` — 3: `ISC-39, ISC-40, ISC-41` (confirmation null).
- `delta.archived` — 10: `ISC-11, 13, 19, 20, 24, 32, 33, 34, 36, 38`; `wasConfirmed: true` ровно у `ISC-11` и `ISC-13`, у остальных false; `verificationBefore` сохранён у 11/13.
- `delta.changed` — 0; `delta.confirmed` — 0; `delta.revoked` — 0; `delta.open.count` — 25 (ids перечислены); `delta.unchanged`: activeConditions 28 / activeConfirmationsUnchanged 28.
- `rules`: `confirmationCarriedToChangedCondition: false`, `localArcReachedIsGlobalConfirmation: false`, meaning — прежнее подтверждение не переносится; `integrity: ok`; `sources`: `.arc-loop/vision/versions/vision-000004/vision.json`, `.arc-loop/vision/versions/vision-000005/vision.json`.

## B2. ISA v30→v31
`history vision vision-000030 vision-000031 --revision e39e47c --json`:
- active 46→46 (delta 0), confirmed 24→25 (+1), milestone 6/6→6/6; added/archived/changed/revoked = 0; `unchanged`: 46 conditions, 45 confirmations; open 21.
- `delta.confirmed` — ровно `ISC-39`, с `verification`, `verificationSource` (`review-697808`, `arcId arc-000043`, `decisionId decision-000001`) и полным `proof`:
  - `proof.review`: `review-697808`, `sequence: 49`, `outcome: confirm`, `reason: …`, `visionCriterionId: ISC-39`, `source: .arc-loop/vision/reviews/review-697808/criterionReview.json`;
  - `proof.assessment`: `decisionId: decision-000001`, `verdict: reached`, `evidenceLinks: 6`, `source: .arc-loop/arcs/arc-000043/assessments/decision-000001/arcAssessment.json`;
  - `proof.facts[0]`: address `arc-000043/loop-000001/turn-000003/run-000001`, `checkId: check-0004`, `criterionId: ISC-4`, `outcome: PASS`, `observed` про независимого исполнителя, 5 тестов, outbox 1198 символов, `resultSha256: 69ecd142…`, `verified: true`, `source.assignment/observations/result` — точные пути Run.
- `rules` подтверждает разделение локального reached и глобального ISA; `integrity: ok`; sources — `vision-000030/vision.json`, `vision-000031/vision.json`.

## B3. Полная выборка e39e47c
`history runs --revision e39e47c --json`:
- `counts`: runs 96, checks 353; outcomes `PASS 217, FAIL 68, INCONCLUSIVE 26, NOT_RUN 41, BLOCKED 1`; runStatus `SATISFIED 52, FAILED 35, INCOMPLETE 9`; awaitingReturn/awaitingResult/inconsistent = 0; `verified` совпадает с `counts`; `integrity: ok`.
- `negativeRuns` 44 (35 FAILED + 9 INCOMPLETE), `incompleteRuns` 9.
- Пример FAILED Run: `arc-000001/loop-000001/turn-000001/run-000001`, `status: FAILED`, failedIds все три; `plan.path: .arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/plan.json`; `assessments`: `decision-000001`, `verdict: open`, `citations: 3`, `resultSha256Matches: true`, `source: .arc-loop/arcs/arc-000001/assessments/decision-000001/arcAssessment.json`; `source.result`, `source.observations` — точные пути Run; `integrity: ok`.
- **dedupe/identity:** `runsByAddress: 96`, `checksByAddress: 353`, `independentDeliveries: 96`, `repeatedDeliveries: []`, `localCheckIds: {distinct: 26, occurrences: 353}`, `assessmentCitations: {links: 219, distinctCitedRuns: 56, distinctCitedResults: 56}`, meaning — проверка локальна для Run, одинаковые ID в разных Run не сливаются, повтор цитирования результата считается один раз на Run/result.
- `nonClaims`: записанные исходы — только записанное исполнителем; structural digest не проверяет истинность наблюдений; выборка не рейтинг; измерения не запускаются, записи не переписываются.

## B4. Выборка 37–43,46
`history runs --revision e39e47c --arcs arc-000037,arc-000038,arc-000039,arc-000040,arc-000041,arc-000042,arc-000043,arc-000046 --json`:
- `selection`: `explicit_arcs`, перечислены 8 арок, `missingArcs: []`.
- `counts`: runs 26, checks 158; `PASS 98, FAIL 22, INCONCLUSIVE 10, NOT_RUN 27, BLOCKED 1`; runStatus `SATISFIED 14, FAILED 9, INCOMPLETE 3`; inconsistent 0; verified совпадает.
- `identity`: runsByAddress 26, checksByAddress 158, localCheckIds distinct 26/occurrences 158, assessmentCitations links 89, distinctCitedRuns 12, distinctCitedResults 12. `assessments` 11.
- От полной выборки по составу: явно выбраны 8 арок (в полной 35 арок с Run), 26/96 Run и 158/353 проверок; содержит единственный BLOCKED и все статусы; более высокая плотность проверок на Run; остальные 27 арок отсутствуют. Вывод о качестве не делается.

## B5. Сравнение 41→43
`history compare --before arc-000041 --after arc-000043 --revision e39e47c --json`:
- `comparison.status: compared`, `missing: []`, `issues: []`, `class: related_observational_cases_unequal_tasks`, `equalConditions: false`.
- `ordering.before` (41): `publishedBeforeObservation: {count: 2, total: 3}`, `counts {before:2, same:1, after:0, unknown:0}`; строки: run-1 same (`5842398…`/`5842398…`), run-2 before (`f8f8f1e…`→`2568c39…`), run-3 before (`015a4b2…`→`2631d46…`).
- `ordering.after` (43): `3/3` before; run-1 `dafcf98…`→`9b586da…`, run-2 `c477887…`→`5ed782d…`, run-3 `e4ef243…`→`851c35f…`; `meaning` прямо предупреждает, что это публикация в Git, не доставка адреса.
- `handoff`: и before, и after — **`status: unknown`**, причина: native-записи содержат публикацию назначения и исходы, но не доставку полного адреса получателю; для фактического handoff нужен отдельный источник (например audit trace). Только отдельный `docs/research/2026-12-27/arc-43-session-comparative-audit.md` даёт фактические 3/3 полного адреса у 43 против 0/3 у 41.
- `comparability`: contract — `equal:false`, `changedParts:["criteria"]`, criteria before 15 / after 18 (onlyBefore 15, onlyAfter 18), measurementContracts equal true (`[]`/`[]`); environment — `equal:false`, changedFields `["targets","revisions","instruments"]`, по 3 разных значения до/после; sample — `equal:false`, changedFields `["arcs","checks"]`, before: arc-000041, 3 Run/15 проверок, after: arc-000043, 3 Run/18 проверок; limits — различия исходов нельзя приписывать одной причине.
- `withheld`: `causality: "not established"`, `timeBenefit: "not measured; no timing data is used"`, `confirmedQuality: "not established; recorded outcomes are not a quality rating"`.

## B6. Арка 39
- `history case arc-000039 --revision e39e47c --json`: latestAssessment `decision-000001`, `verdict: reached`; summary содержит неблагоприятный факт `transport.test.ts` дважды 60s, отдельно 30.3s, и запись про назначение run-2 после измерения 16:37–16:38 MSK; linkedCriteria: links 4, distinct 3, confirmed `ISC-50`, `ISC-22`, retained `ISC-10`.
- `history runs --arcs arc-000039 --revision e39e47c --json`: 2 Run, 8 checks, PASS 8, SATISFIED 2; оба Run `counts.PASS=4` (4/4 PASS — да).
- `history compare --before arc-000039 --after arc-000039 --revision e39e47c --json`: `ordering`: `publishedBeforeObservation 0/2`, `same: 2` (`b3681cc…` для run-1, `e88a456…` для run-2) → назначение не опубликовано раньше наблюдений.
- `capabilityLayers`: те же слои, что для 39: availability recorded; invocation/contract not_recorded_in_native_records; observed application unknown; recipientResult recorded `reached`; transfer unknown.

## B7. Случай 43
`history case arc-000043 --revision e39e47c --json`:
- `assessments`: одна `decision-000001` → `reached`; `latestAssessment` reached; local result 43 reached.
- `linkedCriteria.counts`: links 5, distinct 4, `confirmed: ["ISC-39"]`, `open: ["ISC-48","ISC-49","ISC-40"]`; у ISC-48 items: status open, confirmation null, probe/threshold/tool как в A7, facts `check-0001`, `check-0006`, `check-0002` (те же тексты), `conclusion` `review-832150` sequence 46 outcome open с exact `missing` и `continuation` (как в A7).
- `capabilityLayers`:
  - `availability`: `status: recorded` (snapshot 0.36.4, 6 bundled packages, defaults release-evidence 0.2.1 / isa-quality 0.1.0 active; projectConnections `absent_defaults_apply`; meaning — только декларация, не invocation/application/result/transfer, число инструментов не оценка);
  - `invocationOrContract`: `status: not_recorded_in_native_records`, все массивы `selectedContracts/localMeasurements/dispatches/responses/typedMeasurements` пустые; meaning — отсутствие в native-записях, не доказательство отсутствия вызовов вне них;
  - `observedApplication`: `status: unknown`, meaning — native observations несут outcome/evidence, free text не разбирается как application claim, нужен отдельный источник/trace;
  - `recipientResult`: `status: recorded`, verdict reached, `decisionId: decision-000001`, полная summary и basis;
  - `transfer`: `status: unknown`, `lessonsSourcedFromArc: []`, reason — нужна последующая независимая работа.
- `integrity: ok`; boundaries явно: unknown не заполняется числом инструментов или зелёными тестами; предыдущие reached/open сохраняются; read-only.

## B8. Случаи 40 и 46
- **40:** `history case arc-000040 --revision e39e47c --json`:
  - assessments: одна `decision-000001` reached; latestAssessment reached; summary с ограничениями и двумя старыми отрицательными Run;
  - linkedCriteria: 4 links/4 distinct: confirmed `ISC-23, ISC-52, ISC-41`; retained `ISC-8`;
  - capabilityLayers: availability recorded (та же snapshot 0.36.4/6 пакетов/defaults); invocationOrContract `not_recorded_in_native_records`; observedApplication `unknown`; recipientResult recorded verdict reached (7 basis); transfer `unknown`.
- **46:** `history case arc-000046 --revision e39e47c --json`:
  - assessments по порядку: `decision-000001` (`open`) → `decision-000002` (`reached`); latestAssessment reached; summary про независимый replay/ordinary+restricted/negative+interrupted/no automatic ISA/all future operators/batch writes;
  - linkedCriteria: 8 links/6 distinct; все retained: `ISC-52, ISC-12, ISC-45, ISC-41, ISC-14, ISC-37`;
  - capabilityLayers: availability recorded (та же); invocationOrContract `not_recorded_in_native_records`; observedApplication `unknown`; recipientResult recorded reached (`decision-000002`, 12 basis); transfer `unknown`.
- **Availability подробно (одинаково для 40 и 46):** snapshot 0.36.4; bundled: `@arc-loop/effect-quality 0.2.2`, `@arc-loop/experience-guide 0.1.0`, `@arc-loop/harness-improvement 0.1.1`, `@arc-loop/isa-quality 0.1.0`, `@arc-loop/outcome-review 0.1.0`, `@arc-loop/release-evidence 0.2.1`; defaultTool=true только `isa-quality` (2 tools) и `release-evidence` (3 tools); `projectConnections.state: absent_defaults_apply`, entries пусты (файла `arc-loop.tools.json` в снимке нет); у всех `availableInSnapshot: true, bundled: true`, у не-default — `projectState: not_connected`; meaning: доступность только декларация, не invocation/application/recipient result/transfer, число инструментов не capability score.

## B9. Испорченный/недостающий факт
`cd /tmp/arc49-rat/tampered-e39e47c && node /tmp/arc49-rat/candidate-7855881/src/composition/arc-loop.ts history runs --json` (exit 0, `source.kind: workspace, readOnly: true`):
- `counts` (сырые по загруженным записям): runs 96, checks 349; PASS 212, FAIL 69, INCONCLUSIVE 26, NOT_RUN 41, BLOCKED 1; runStatus SATISFIED 52, FAILED 35, INCOMPLETE 9; **inconsistent: 3**.
- `verified`: **93 Run, 339 checks**, PASS 206, FAIL 65, INCONCLUSIVE 26, NOT_RUN 41, BLOCKED 1; SATISFIED 50, FAILED 34, INCOMPLETE 9.
- `integrity.status: issues`, 7 issues по 3 Run:
  1. `arc-000040/loop-000001/turn-000001/run-000002`: `ASSIGNMENT_DIGEST_MISMATCH` на `observations.json` («observations.assignmentSha256 does not match the assignment record») и `ASSIGNMENT_DIGEST_MISMATCH` на `result.json`; Run `state: INCONSISTENT`;
  2. `arc-000038/loop-000002/turn-000001/run-000004`: `MISSING_OBSERVATIONS` на `result.json` («A result exists without its observations record»), `status` в Run-записи SATISFIED, но `counts: null`, `state: INCONSISTENT`, `source.observations: null`;
  3. `arc-000041/loop-000001/turn-000003/run-000001`: `OBSERVATIONS_DIGEST_MISMATCH`, `RESULT_COUNTS_MISMATCH`, `RESULT_FAILED_IDS_MISMATCH`, `RESULT_STATUS_MISMATCH` («result.status is SATISFIED, observations imply FAILED»), `state: INCONSISTENT`.
- Отсутствующее/неизвестное не становится подтверждением: inconsistent runs не входят в `verified`; arc-38 остаётся без counts; arc-41 в `runs` показывает count из испорченного observations (4 PASS/1 FAIL), но integrity явно фиксирует расхождение и исключение из verified.
- Изменённый измеритель/контракт (arc-40 assignment `instrument.sourceSha256` → `ffff…`) отличается от изменения выборки (arc-41 наблюдение check-0001 PASS→FAIL/TAMPERED) и пропуска (arc-38 нет observations): разные integrity-коды и разные затронутые хэши.

## B10. Воспроизводимость и границы
- **Повторный запуск совпадает:** повторные `history runs --revision e39e47c`, `history vision 4 5 --revision e39e47c`, `history case arc-000043 --revision e39e47c`, `history compare 41 43 --revision e39e47c` дали **байт-идентичные** выводы (`cmp` = 0 для всех четырёх).
- **Исходные записи не меняются:** `git status --short` в candidate и base остался только `?? node_modules` (предсуществовавший симлинк); `.arc-loop` не изменён; tampered остался 612 файлов, хэши и mtime испорченных файлов не изменились. `history` только читает Git/ФС (`src/modules/history/source.ts` — read-only Git-команды без checkout/write; `history/index.ts` — проекции из store/read records).
- **Измерения/инструменты:** не вызываются; в `nonClaims` прямо «No measurement is invoked and no primary record is rewritten by this projection»; в boundaries — read-only, unknown не заполняется. Мы проверили отсутствие записи и по git-status/файлам.
- **Что сообщается как unknown/недоступное и не становится подтверждением:**
  - case: `invocationOrContract: not_recorded_in_native_records`, `observedApplication: unknown`, `transfer: unknown`; boundaries: unknown не заменяется числом инструментов/зелёными тестами;
  - compare: `handoff: unknown` (native не знает доставки полного адреса), `withheld`: causality not established, timeBenefit not measured, confirmedQuality not established; пустой/неизвестный handoff не превращается в 3/3;
  - vision: `confirmationCarriedToChangedCondition:false`, `localArcReachedIsGlobalConfirmation:false`;
  - tampered: missing/mismatched runs помечены INCONSISTENT и исключены из `verified`; `counts` остаётся сырым — важно читать `verified`/`integrity`, а не только `counts`.
- **Абсолютные пути/секреты:** домашних путей (`/Users/…`), `/private/…` и секретов/токенов/паролей в history-выводе не найдено. В цитатах исторических `evidence` встречаются абсолютные временные пути из самих primary-записей: `/var/folders/jl/wlqvk7_17hv0_0mcd3pg0br00000gn/T/arc39-VgTfMZ/report.json`, `/tmp/arc39-pack/…`, `/tmp/arc39-broad-final.log`, `/tmp/arc39-effect-final.log`, `/tmp/arc43-clean2`. Это не новые приватные пути кандидата, а дословные evidence-строки снимка; при желании их можно редактировать только с пометкой об изменении цитаты.

---

# Команды и ручные соединения маршрута B

```bash
cd /tmp/arc49-rat/candidate-7855881
git rev-parse HEAD; git status --short; node -p "require('./package.json').version"
node src/composition/arc-loop.ts history --help
node src/composition/arc-loop.ts history vision --help / runs --help / compare --help / case --help
node src/composition/arc-loop.ts history vision vision-000004 vision-000005 --revision e39e47c --json
node src/composition/arc-loop.ts history vision vision-000030 vision-000031 --revision e39e47c --json
node src/composition/arc-loop.ts history runs --revision e39e47c --json
node src/composition/arc-loop.ts history runs --revision e39e47c --arcs arc-000037,arc-000038,arc-000039,arc-000040,arc-000041,arc-000042,arc-000043,arc-000046 --json
node src/composition/arc-loop.ts history compare --before arc-000041 --after arc-000043 --revision e39e47c --json
node src/composition/arc-loop.ts history case arc-000039 --revision e39e47c --json
node src/composition/arc-loop.ts history runs --arcs arc-000039 --revision e39e47c --json
node src/composition/arc-loop.ts history compare --before arc-000039 --after arc-000039 --revision e39e47c --json
node src/composition/arc-loop.ts history case arc-000043 --revision e39e47c --json
node src/composition/arc-loop.ts history case arc-000040 --revision e39e47c --json
node src/composition/arc-loop.ts history case arc-000046 --revision e39e47c --json
cd /tmp/arc49-rat/tampered-e39e47c && \
  node /tmp/arc49-rat/candidate-7855881/src/composition/arc-loop.ts history runs --json
# повторы для cmp:
node ... history runs --revision e39e47c --json > /tmp/arc49b-q3-rerun.json; cmp ...
node ... history vision vision-000004 vision-000005 --revision e39e47c --json > ...; cmp ...
node ... history case arc-000043 --revision e39e47c --json > ...; cmp ...
node ... history compare --before arc-000041 --after arc-000043 --revision e39e47c --json > ...; cmp ...
git status --short  # candidate и base
# проверка версий package.json снимка; grep абсолютных путей/секретов по выводам
node -e "... package.json + src/tools/*/package.json ..."
grep -HoE '(/Users/|/private/|/var/folders/|/tmp/)[^" ,;\\]*' /tmp/arc49b-*.json
grep -HinE '(token|secret|password|api[_-]?key|bearer|ghp_|sk-)' /tmp/arc49b-*.json
```

**Числа B:**
- **Ручных соединений — 4:** (1) Q4 — сравнение полной и усечённой выборок; (2) Q5 — состыковка `handoff: unknown` кандидата с отдельным audit-документом; (3–4) Q6 — сборка ответа из `history case` (неблагоприятный факт) + `history runs` (4/4 PASS) + `history compare` (0/2 раньше).
- **Первичных файлов `.arc-loop`, открытых вручную сверх вывода готовых команд, — 0.** Отдельный внешний документ — 1 (`docs/research/2026-12-27/arc-43-session-comparative-audit.md`, он прямо задан входом для Q5). Дополнительно для расследования расхождения версии availability прочитаны `package.json` снимка и 6 `src/tools/*/package.json` (7 файлов), но это проверка, а не необходимое ручное соединение для ответа.

---

# 5. Сравнение маршрутов

- **Совпадение фактов:** все количественные и идентификационные ответы совпали: v4→v5 (3/10/0/0/0, 38→31, 8→6, 25 open, 2 архивных подтверждённых), v30→v31 (46→46, 24→25, только ISC-39 и цепочка `review-697808 → decision-000001 → turn-000003/run-000001/check-0004`), полная выборка (96/353, 217/68/26/41/1, 52/35/9), выборка 37–43,46 (26/158, 98/22/10/27/1, 14/9/3), публикация 41 2/3 и 43 3/3, 41/43 handoff 0/3 против 3/3 только в audit-документе, арка 39 4/4 и таймауты, арка 43 (reached; 1 confirmed ISC-39; open 48/49/40; ISC-48 probe/threshold/missing/continuation), 40 и 46 (история оценок 40: reached; 46: open→reached; слои), tampered (3 повреждённых Run, 7 integrity issues, verified 93/339, inconsistent 3).
- **Где B сократил ручные соединения без потери точности:** Q1/Q2 — один `history vision` вместо двух `vision show` + ручного diff и вытаскивания proof; Q3 — один `history runs` вместо обхода 96 result/observations/49 assessments, с готовыми `identity`, `assessmentCitations`, integrity и `negativeRuns`; Q4 — один фильтрованный вызов вместо отбора по каталогам; Q7/Q8 — один `history case` вместо assessment + `vision compare` + разбора Run/оценок; Q9 — один `history runs` c явными кодами и разделением raw/verified вместо diff+sha+`arc show`; Q10 — байт-идентичность и read-only проверяются прямо.
- **Где B не заменяет ручную работу:** фактический handoff полного адреса (Q5) кандидат честно оставляет `unknown` — без отдельного audit-документа ответа нет; Q6 требует трёх команд (`case`, `runs`, `compare` даже с тем же arc для порядка); Q4 подвыборка vs полная требует сравнить два вывода; Q1 «changed 0» не включает 10 изменений метаданных архива — их надо читать в `archived`.

# 6. Замеченные ошибки, неясности и ограничения кандидата

1. **Сильная сторона, не ошибка:** `history compare` не выдумывает handoff из native-записей и явно отдаёт `unknown` + требует отдельный источник; это точно соответствует границе доказательств.
2. **Неудобство Q6:** порядок публикации assignment/observation доступен только через `history compare`; для одной арки пришлось вызывать `compare --before arc-000039 --after arc-000039`. В `history case`/`history runs` этого порядка нет — лишний шаг и риск нестандартного использования.
3. **Raw `counts` в tampered-режиме:** команда `history runs` в испорченной копии завершается с exit 0, а верхнеуровневый `counts` включает inconsistent-записи (96 Run/349 checks, PASS 212). Только `verified` (93/339) и `integrity.issues` показывают, что три Run нельзя считать. Если потребитель смотрит только `counts`, он может принять повреждённые данные за подтверждённые; стоит явно предупреждать/делать verified основным либо помечать raw.
4. **Код для arc-40:** изменён именно `assignment.json` (`instrument.sourceSha256`), но сообщения `ASSIGNMENT_DIGEST_MISMATCH` указывают на `observations.json`/`result.json` (которые больше не совпадают с assignment). По сути верно, но имя файла-первопричины не названо.
5. **Availability одинакова для 40 и 46:** `history case` показывает общую доступность снимка 0.36.4, а не историческую доступность возможности каждой арки; поля `snapshot/defaultTools/bundleDependencies` могут создать впечатление per-arc ответа. В `meaning` оговорено, что это declaration only.
6. **`observedApplication: unknown` при наличии текста о применении:** в observations 43/40/46 есть описания реальных проб, но кандидат принципиально не парсит free text и оставляет слой unknown; это консервативно и честно, но читателю может показаться противоречием — нужен отдельный trace-источник (в Q7 аудит-документ его частично даёт, но сам `history case` его не читает).
7. **`recipientResult: recorded`:** это записанная локальная оценка `reached`, а не независимо проверенная истина и не глобальный ISA; `meaning` это оговаривает, но название слоя может вводить в заблуждение.
8. **Версии availability:** в base worktree `prepare --all-tools` из-за симлинка `node_modules` на текущий `~/Projects/arc-loop` показал `@arc-loop/release-evidence 0.2.2`; `history case --revision e39e47c` по Git-снимку даёт корректную 0.2.1 (совпадает с `src/tools/release-evidence/package.json` снимка). Это ограничение окружения route A, но его стоит знать при сравнении.
9. **Абсолютные временные пути в цитатах:** не секреты, но в выводе B присутствуют исторические `/var/folders/...` и `/tmp/...` из evidence-строк; если требуется их скрывать, кандидат сам не редактирует первоисточники — это правильно для точности, но может быть ограничением приватности вывода.
10. **Секретов и домашних путей не найдено;** измерения и запись не выполняются, повторные чтения байт-идентичны.
