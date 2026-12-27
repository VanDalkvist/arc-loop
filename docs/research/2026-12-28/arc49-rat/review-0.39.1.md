# Arc 49 · независимая проверка кандидата 0.39.1 (independent-49-max)

Получена через прямой `send(wait:true)` 28.12.2026 по адресу Run `arc-000049/loop-000001/turn-000001/run-000003` (назначение опубликовано до проверки в commit 35d65e7). Проверялся установленный архив `arc-loop-0.39.1.tgz` sha256 `ec7b476a6beda1618b8342da2a5032a062dbaaba1ab190b8fa60cfd6ec6b8093` и исходник `cfe3db9` (tag v0.39.1). Вердикт: PASS по всем пяти локальным критериям, блокеров нет; остаточные ограничения перечислены ревьюером.

---

# Независимая проверка Arc 49 · кандидат 0.39.1 (cfe3db9)

**Итог: PASS по всем пяти локальным критериям. Блокеров нет.**

Проверка выполнена по установленному архиву `/tmp/arc49-release-391/arc-loop-0.39.1.tgz` (sha256 `ec7b476a6beda1618b8342da2a5032a062dbaaba1ab190b8fa60cfd6ec6b8093`), установленному потребителю `/tmp/arc49-release-391/consumer/node_modules/.bin/arc-loop` (0.39.1) и исходникам `/tmp/arc49-rat/candidate-cfe3db9` (HEAD `cfe3db97a9eb5435093d1f81ea302f683190c78e`, tag `v0.39.1`). Назначение `arc-000049/loop-000001/turn-000001/run-000003` опубликовано в `35d65e7`; `620f9b5` и `cfe3db9` совпадают по `src/package.json/dist`, различаются только docs.

## Вердикты по check-0001…0005

### check-0001 (ISC-1) — PASS
**Основание:**
- `history vision vision-000004 vision-000005 --revision e39e47c --json` (установленный 0.39.1): active **38→31**, confirmed **8→6**, added **3** (`ISC-39, ISC-40, ISC-41`), archived **10** (`ISC-11, 13, 19, 20, 24, 32, 33, 34, 36, 38`), из них `wasConfirmed:true` ровно у `ISC-11` и `ISC-13`; `changed=0`, `confirmed=0`, `revoked=0`, `open=25`, `unchanged.activeConditions=28`, `unchanged.activeConfirmationsUnchanged=28`; `confirmationCarriedToChangedCondition:false`, `localArcReachedIsGlobalConfirmation:false`; `integrity:ok`; sources — `.arc-loop/vision/versions/vision-000004/vision.json` и `.../vision-000005/vision.json`.
- `history vision vision-000030 vision-000031 --revision e39e47c --json`: active **46→46**, confirmed **24→25**, added/archived/changed/revoked **0**, ровно `ISC-39`, `open=21`. Proof: `review-697808` (`confirm`, sequence 49) → `arc-000043/assessments/decision-000001/arcAssessment.json` (`reached`, 6 evidence links) → `arc-000043/loop-000001/turn-000003/run-000001/check-0004` PASS (`resultSha256 69ecd142…`), `proof.status=verified`.
- Независимая сверка по файлам снимка e39e47c подтвердила те же числа; SHA `result.json` совпал с `resultSha256` в `review-697808`; `check-0004` — PASS, result SATISFIED 6 PASS; `vision-000031` имеет verification только у `ISC-39`, у `ISC-48/49/40` — нет.
- Тесты 11/11 включают `diffVision never carries an old confirmation to a changed condition on the same ID`.

**Сильнейший контрпример:** попытка выдать локальный `reached` арки 43 или архивное подтверждение за глобальный/перенесённый зачёт. Кандидат это не делает: правила `false/false`, `ISC-39` получает отдельную запись confirmation, archived `ISC-11/13` исключены из активного счёта, `changed`-условия подтверждение не наследуют. Контрпример не сработал.

### check-0002 (ISC-2) — PASS
**Основание:**
- `history runs --revision e39e47c --json`: **96 Run / 353 checks**; исходы **PASS 217 / FAIL 68 / INCONCLUSIVE 26 / NOT_RUN 41 / BLOCKED 1**; статусы **SATISFIED 52 / FAILED 35 / INCOMPLETE 9**; `negativeRuns=44` (35 FAILED + 9 INCOMPLETE), `incompleteRuns=9`; `integrity:ok`.
- Выборка `--arcs arc-000037,arc-000038,arc-000039,arc-000040,arc-000041,arc-000042,arc-000043,arc-000046`: **26 Run / 158 checks**; **PASS 98 / FAIL 22 / INCONCLUSIVE 10 / NOT_RUN 27 / BLOCKED 1**; **SATISFIED 14 / FAILED 9 / INCOMPLETE 3**; `selection.kind=explicit_arcs`, `missingArcs:[]`.
- Негативный Run `arc-000001/loop-000001/turn-000001/run-000001`: FAILED, 3 FAIL; план `.arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/plan.json`; assessment `decision-000001` (`open`) с 3 citations, `resultSha256Matches:true`; точные source-пути `result.json` и `observations.json` присутствуют.
- Дедупликация: `runsByAddress=96`, `checksByAddress=353`, `independentDeliveries=96`, `repeatedDeliveries=[]`, `localCheckIds={distinct:26, occurrences:353}`, `assessmentCitations={links:219, distinctCitedRuns:56, distinctCitedResults:56}`. Независимо по `.arc-loop`: 49 assessments, 219 ссылок, 56 различных Run/resultSha, 26 локальных `checkId` на 353 адреса, дублей `checkId` внутри Run нет.
- **Испорченная копия** (`/tmp/arc49-rat/tampered-e39e47c`, установленный 0.39.1): raw `counts` 96 Run/349 checks (`PASS 212/FAIL 69/INCONCLUSIVE 26/NOT_RUN 41/BLOCKED 1`, SATISFIED 52/FAILED 35/INCOMPLETE 9, `inconsistent:3`); `verified`: **93 Run/339 checks** (`PASS 206/FAIL 65/INCONCLUSIVE 26/NOT_RUN 41/BLOCKED 1`, SATISFIED 50/FAILED 34/INCOMPLETE 9). Явные 7 issues: `MISSING_OBSERVATIONS` (arc-38 run-4, `counts:null`, `state:INCONSISTENT`), 2× `ASSIGNMENT_DIGEST_MISMATCH` (arc-40 run-2, сообщения теперь прямо говорят, что может быть изменён `assignment.json`), `OBSERVATIONS_DIGEST_MISMATCH` + `RESULT_COUNTS_MISMATCH` + `RESULT_FAILED_IDS_MISMATCH` + `RESULT_STATUS_MISMATCH` (arc-41 run-1). **Исправление RAT подтверждено:** присутствуют `warning`, `countsScope: raw_readable_records_including_inconsistent_runs`, `verifiedScope: runs_without_integrity_issues`.
- Пустая/отсутствующая выборка: `history compare --before arc-000041 --after arc-000099 --revision e39e47c` → `status: insufficient`, `delta: null`, `missing: after sample has no runs/assigned outcomes`, `issues:[MISSING_ARC]`, `withheld` без заявлений причинности/времени/качества. Неверная ревизия → `UNKNOWN_REVISION` (exit 2), `arc-1` → `INVALID_ARC_ID`, пустой список → `EMPTY_ARC_SELECTION`, `history case not-an-arc` → `INVALID_ID`.

**Сильнейший контрпример:** та же испорченная копия с отсутствующим observation, изменённым assignment (измерителем) и изменённым outcome наблюдения. Все три случая обнаружены разными кодами, помечены INCONSISTENT и исключены из `verified`; отсутствующее не стало PASS. Остаточная оговорка: при integrity issues exit code остаётся 0, а raw `counts` включает inconsistent Run — нужно читать `warning`/`verified`/`integrity`; это явно обозначено и не скрывает ошибку.

### check-0003 (ISC-3) — PASS
**Основание:**
- `history compare --before arc-000041 --after arc-000043 --revision e39e47c --json`: `ordering.before.publishedBeforeObservation = 2/3` (same 1: run-1 `5842398`; before: `f8f8f1e→2568c39`, `015a4b2→2631d46`), `ordering.after = 3/3` (`dafcf98→9b586da`, `c477887→5ed782d`, `e4ef243→851c35f`); независимый `git merge-base --is-ancestor` по снимку дал то же.
- `handoff.before` и `handoff.after` — **unknown**, с причиной «native records … not delivery of the full address». Только отдельный `docs/research/2026-12-27/arc-43-session-comparative-audit.md` даёт **0/3 → 3/3** полного адреса и 1/3→3/3 назначений до handoff; `history` это не подменяет.
- `comparability`: `class=related_observational_cases_unequal_tasks`, `equalConditions:false`; contract `equal:false`, `changedParts:[criteria]` (15 vs 18 критериев, measurementContracts пусты с обеих сторон); environment `equal:false`, `changedFields:[targets,revisions,instruments]`; sample `equal:false`, `changedFields:[arcs,checks]`, 41 = 3 Run/15 checks, 43 = 3 Run/18 checks.
- `withheld`: `causality: not established`, `timeBenefit: not measured; no timing data is used`, `confirmedQuality: not established; recorded outcomes are not a quality rating`.
- Арка 39: `history runs --arcs arc-000039 --revision e39e47c` даёт 2 Run/8 checks, оба **4/4 PASS**, SATISFIED; `history case arc-000039` сохраняет `reached` и содержит в summary отрицательные факты: таймауты `transport.test.ts` 60s дважды / отдельно 30.3s, а также дефекты 0.33.0/0.33.1 и запись, что замер Run 2 сделан до назначения. **Исправление RAT:** в `history case arc-000039` теперь есть `ordering` — **0/2** раньше наблюдений, 2/2 same commit (`b3681cc`, `e88a456`).

**Сильнейший контрпример:** вывести handoff из Git-порядка, посчитать 4/4 отсутствием отрицательных фактов или заявить ускорение/качество по 41→43. Кандидат явно оставляет handoff unknown, сохраняет отрицательные факты 39, а `withheld` запрещает причинность/время/качество. Не сработало.

### check-0004 (ISC-4) — PASS
**Основание:**
- `history case arc-000043 --revision e39e47c`: сохранён локальный `reached` (`decision-000001`, 6 evidence links); `linkedCriteria.counts`: 5 links → 4 distinct ISC, **confirmed: `ISC-39`**, **open: `ISC-48, ISC-49, ISC-40`**.
- `ISC-48`: статус open, `confirmation:null`, probe `{manual: "Дать одинаковый дефект в двух средах: сигнал отсутствует либо виден только после выдачи.", threshold: "Во втором случае исправляется момент обратной связи, а не добавляется дублирующая проверка."}`, facts `check-0001`, `check-0006`, `check-0002` (PASS, 0.36.2), conclusion `review-832150` (`outcome:open`) с `missing: "Two comparable environments with the same defect, absent signal versus late signal, and observed changed moment of delivery in the latter."` и `continuation` про наблюдение решения/доставки до handoff. Аналогично заполнены `ISC-49` и `ISC-40`.
- **Слои для 40/43/46:**
  - `availability`: `status:recorded`, **`scope: snapshot_distribution`** (исправление RAT), snapshot `arc-loop 0.36.4`, 6 bundled-пакетов, default-инструменты `release-evidence 0.2.1` и `isa-quality 0.1.0`, `arc-loop.tools.json` отсутствует → `absent_defaults_apply`; у `harness-improvement 0.1.1` `defaultTool:false`, `projectState:not_connected`; meaning прямо говорит, что это не вызов/применение/результат/перенос и число инструментов не оценка;
  - `invocationOrContract`: `not_recorded_in_native_records` (все массивы пустые; отсутствие в native-записях, не доказательство отсутствия внешних вызовов);
  - `observedApplication`: `unknown`;
  - `recipientResult`: `status:recorded`, **`kind: recorded_local_assessment`**, **`independentlyVerified:false`** (исправление RAT), verdicts: 40 — `reached` (7 basis), 43 — `reached` (6 basis), 46 — `reached` (12 basis);
  - `transfer`: `unknown`, `lessonsSourcedFromArc:[]`, с требованием последующего независимого случая.
- 40: история оценок `decision-000001: reached`; linked confirmed `ISC-23, ISC-52, ISC-41`, retained `ISC-8`. 46: история сохранена `decision-000001: open → decision-000002: reached`, linked 8 links/6 distinct retained (`ISC-52, 12, 45, 41, 14, 37`). 43: ordering 3/3 подтверждён в case.
- Количество инструментов и зелёные тесты не подставляются вместо application/transfer/recipient: поля остаются unknown/recorded-local-assessment с явными границами.

**Сильнейший контрпример:** принять наличие пакета/7 соединений/108 тестов за фактическое применение, доставку результата или перенос; либо принять `recipientResult` за независимо проверенный факт. Кандидат разводит слои и прямо помечает `scope`, `kind`, `independentlyVerified:false`; условие 43 1 confirm/3 open сохраняется. Не сработало.

### check-0005 (ISC-5) — PASS
**Основание:**
- **Слепой RAT:** как независимый читатель я прошёл маршрут A (0.36.4, 18 ручных соединений, 27 точечно открытых первичных файлов + агрегатные скрипты) и маршрут B (0.39.0, 4 соединения, 0 первичных `.arc-loop` файлов + audit-документ для Q5); все количественные и идентификационные ответы совпали с ключом. После исправлений 0.39.1 проверены установленным архивом: все ответы сохранились, а `history case` теперь содержит `ordering` (убирает прежний обходной `compare arc→arc` для Q6), `warning/scope` и `availability.scope`/`recipient kind`.
- **Повторяемость:** повторные установленные CLI-вызовы `history vision` (обе пары), `history runs` (полная и 26/158), `history compare 41→43`, `history case 43` дали **байт-идентичные** файлы (`cmp` = 0); исходный CLI из cfe3db9 совпал с установленным архивом по всем четырём видам команд.
- **CLI ↔ MCP:** через установленный `dist/composition/arc-loop.js --mcp` вызваны `history_vision` (2), `history_runs` (2), `history_compare` (1), `history_case` (4) с `revision:e39e47c`; все 9 ответов `structuredContent` **deepEqual** соответствующим CLI JSON. Tools/list содержит `history_case`, `history_compare`, `history_runs`, `history_vision`.
- **Read-only/без измерений:** production-код `src/modules/history/*` и `cli/history.ts` не содержит write-вызовов; `source.ts` использует только read-only Git (`rev-parse`, `ls-tree`, `cat-file`, `log`, `merge-base`, `diff`) и чтение ФС; `history` не импортирует/не вызывает обработчики инструментов. Хэши и mtime всех файлов `.arc-loop` в candidate-cfe3db9 (686 файлов), base (613), tampered (612) до/после CLI, MCP и тестов **совпали**; `git status` candidate/base не изменился (только ранее существовавший `?? node_modules`). Все мои временные записи — в `/tmp/arc49-review391`.
- **Тесты:** `node --test src/modules/history/history.test.ts` — **11/11 pass** (включая CLI/MCP parity, negative fixtures, exact revision); полный набор из `package.json` (`node --test --test-concurrency=3 src/modules/*/*.test.ts src/tools/*/*.test.mjs`) — **130/130 pass**, 0 fail/skip, 201 s.
- **Неизвестное/недоступное:** `handoff` unknown; `observedApplication`/`transfer` unknown; `invocationOrContract` not_recorded; `empty/missing sample` → insufficient/delta:null; `UNKNOWN_REVISION`/`INVALID_ARC_ID`/`EMPTY_ARC_SELECTION` — явные ошибки; tampered → issues + verified отдельно.
- **Приватность:** в выводах 0.39.1 нет `/Users/…`, `/private/…`, `/tmp/arc49-rat/...`, `/tmp/arc49-release-391/...`, секретов/токенов/паролей. Остаются только исторические evidence-строки из native-записей снимка: `/tmp/arc39-pack/...`, `/tmp/arc39-broad-final.log`, `/tmp/arc39-effect-final.log`, `/tmp/arc43-clean2`, `/var/folders/jl/.../arc39-VgTfMZ/report.json`; это не новые пути кандидата, а дословные цитаты сохранённых наблюдений.

**Сильнейший контрпример:** скрытая запись/изменение файла, повторный вызов измерения, превращение unknown в подтверждение или утечка приватного пути. Проверка хэшей/mtime, кода и grep выводов не нашла ни одного; единственная оговорка — исторические абсолютные temp-пути в цитатах native-evidence, не созданные кандидатом.

## Реально выполненные команды и проверки (основное)

```bash
# артефакты и соответствие архива источнику
cd /tmp/arc49-rat/candidate-cfe3db9
git rev-parse HEAD; git status --short; node -p "require('./package.json').version"
shasum -a 256 /tmp/arc49-release-391/arc-loop-0.39.1.tgz
/tmp/arc49-release-391/consumer/node_modules/.bin/arc-loop --version
git diff --name-status 620f9b5 cfe3db9   # только docs; src/package/dist без изменений
diff -qr dist /tmp/arc49-release-391/consumer/node_modules/arc-loop/dist
shasum -a 256 dist/modules/history/index.js .../consumer/.../dist/modules/history/index.js
tar -xOzf ...tgz package/dist/modules/history/index.js | shasum -a 256

# установленный архив 0.39.1, CLI, точный снимок e39e47c
BIN=/tmp/arc49-release-391/consumer/node_modules/.bin/arc-loop
cd /tmp/arc49-rat/candidate-cfe3db9
$BIN history vision vision-000004 vision-000005 --revision e39e47c --json
$BIN history vision vision-000030 vision-000031 --revision e39e47c --json
$BIN history runs --revision e39e47c --json
$BIN history runs --revision e39e47c --arcs arc-000037,arc-000038,arc-000039,arc-000040,arc-000041,arc-000042,arc-000043,arc-000046 --json
$BIN history runs --arcs arc-000039 --revision e39e47c --json
$BIN history compare --before arc-000041 --after arc-000043 --revision e39e47c --json
$BIN history case arc-000039 --revision e39e47c --json
$BIN history case arc-000040 --revision e39e47c --json
$BIN history case arc-000043 --revision e39e47c --json
$BIN history case arc-000046 --revision e39e47c --json

# negative controls
cd /tmp/arc49-rat/tampered-e39e47c && $BIN history runs --json
$BIN history runs --revision no-such-revision --json            # exit 2 UNKNOWN_REVISION
$BIN history runs --revision e39e47c --arcs arc-1 --json       # exit 2 INVALID_ARC_ID
$BIN history runs --revision e39e47c --arcs ' , ' --json       # exit 2 EMPTY_ARC_SELECTION
$BIN history runs --revision e39e47c --arcs arc-000099 --json  # MISSING_ARC, issue+warning
$BIN history compare --before arc-000041 --after arc-000099 --revision e39e47c --json # insufficient, delta:null
$BIN history case not-an-arc --revision e39e47c --json         # exit 2 INVALID_ID

# MCP parity (установленный dist, cwd candidate-cfe3db9)
node /tmp/arc49-review391/mcp-check.js   # tools/list + 9 calls deepEqual CLI

# независимая сверка по base-e39e47c и git
node /tmp/arc49-review391/independent-check.js
# (счёт 96/353, 26/158, v4→v5, v30→v31, даты/коммиты 41/43, review-697808, assessments 39/40/43/46, 4/4 PASS 39, review-832150)

# тесты и read-only
node --test src/modules/history/history.test.ts          # 11/11 pass
node --test --test-concurrency=3 src/modules/*/*.test.ts src/tools/*/*.test.mjs  # 130/130 pass
# сравнение shasum/mtime .arc-loop до/после и git status candidate/base/tampered
# grep абсолютных путей и секретов по всем JSON-выводам и ошибкам
```

## Найденные проблемы/блокеры и остаточные ограничения

**Блокеров нет.** Существенных несоответствий критериям не обнаружено; исправления RAT в 0.39.1 подтверждены на установленном архиве.

Остаточные (не блокирующие) ограничения:
1. **Integrity issues не меняют exit code:** `history runs` в испорченной копии возвращает exit 0; raw `counts` включает inconsistent Run. Предупреждение, `countsScope`, `verifiedScope` и `verified` теперь явно разведены, но автоматический потребитель обязан смотреть `integrity`/`verified`, а не только `counts`.
2. **Исторические абсолютные temp-пути** в evidence-цитатах (`/tmp/arc39-...`, `/var/folders/...`) остаются в выводе как часть сохранённых native-наблюдений; новых путей workspace/home и секретов нет.
3. **`availability` — снимок дистрибутива**, а не историческая возможность отдельной арки; это явно помечено `scope: snapshot_distribution`.
4. **`recipientResult` — recorded local assessment**, не независимо проверенный результат получателя; это явно помечено `kind` и `independentlyVerified:false`.
5. **`observedApplication` остаётся unknown** по native-записям (free text не парсится как трасса применения); для применения нужен отдельный источник.
6. **Фактический handoff 0/3→3/3** по-прежнему требует отдельного audit-документа; `history compare` честно отдаёт `unknown` и не подменяет его Git-порядком.
7. 0.39.1 проверен тем же независимым читателем после слепого RAT 0.39.0; изменения 0.39.1 носят добавляющий/уточняющий характер, все прежние ответы и числа на установленном архиве сохранены.
