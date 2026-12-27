# Arc 49 RAT · ключ оценщика (не показывать слепому читателю)

Снимок: `e39e47cc114756ab3b618062271d262373e365bf` (e39e47c). Ключ сверен по первичным записям снимка и продуктовым командам кандидата 0.38.0/0.39.0 (до фиксации версии). Оценка ответа — по фактам ниже; формулировки читателя могут отличаться.

## 1. ISA v4→v5

- `vision-000004` → `vision-000005`: активных **38 → 31** (Δ −7); подтверждённых среди активных **8 → 6** (Δ −2); milestone «Первое самостоятельное решение…» 3 критерия.
- Добавлено **3**: `ISC-39`, `ISC-40`, `ISC-41`.
- Архивировано **10**: `ISC-11`, `ISC-13`, `ISC-19`, `ISC-20`, `ISC-24`, `ISC-32`, `ISC-33`, `ISC-34`, `ISC-36`, `ISC-38`; из них ранее подтверждены **2**: `ISC-11`, `ISC-13`.
- Изменённых условий/подтверждений нет; отозванных нет; неизменных активных условий **28**; открытых активных в v5 **25**.
- Старый зачёт не переносится: добавленные/изменённые/архивированные условия не наследуют прежнее подтверждение; локальный `reached` арки и глобальное подтверждение ISA — разные записи.
- Источники: `.arc-loop/vision/versions/vision-000004/vision.json`, `.arc-loop/vision/versions/vision-000005/vision.json` (и их канонические SHA-256 в записях).

## 2. ISA v30→v31

- Активных **46 → 46** (все 46 условий по тексту и probe те же); подтверждённых **24 → 25**.
- Ровно одно новое подтверждение: **`ISC-39`**. Открытых активных после — **21**. Добавленных/архивированных/изменённых/отозванных нет.
- Цепочка: `verificationSource` у `ISC-39` → `criterionReview` **review-697808** (`.arc-loop/vision/reviews/review-697808/criterionReview.json`, outcome `confirm`, conditionSha256 совпадает с текущим probe, factsSha256 = `8a808b51827c3135c30b6af64490b9105d27fdbfc8280d073392f314f06a92e8`) → `arc-000043/assessments/decision-000001/arcAssessment.json` (`decision-000001`, verdict `reached`) → факт: локальный `ISC-4`, `loop-000001/turn-000003/run-000001`, `check-0004` PASS, resultSha256 `69ecd1427999d37d3875550bdd080719f4bce130239a16d233fea4bd57e21ccf`, наблюдение `.arc-loop/arcs/arc-000043/loops/loop-000001/turns/turn-000003/runs/run-000001/observations.json`.
- Вердикт арки 43 `reached` — локальная оценка обещания арки; глобальное подтверждение ISA появилось отдельной записью `criterionReview`/`vision-000031`, а не автоматически из `reached`.
- Источники: `vision-000030`, `vision-000031`, review и assessment выше.

## 3. Полная выборка e39e47c

- Назначения/Run: **96**; назначенные проверки: **353** (все 96 Run имеют result).
- Пять исходов: **PASS 217**, **FAIL 68**, **INCONCLUSIVE 26**, **NOT_RUN 41**, **BLOCKED 1**.
- Статусы Run: **SATISFIED 52**, **FAILED 35**, **INCOMPLETE 9**.
- Отрицательные Run: FAILED **35**; неполные: INCOMPLETE **9**; всего с FAILED/INCOMPLETE 44.
- Пример FAILED Run: `arc-000037/loop-000001/turn-000001/run-000001` — FAILED, counts PASS 1 / FAIL 8 / NOT_RUN 17, failedIds `check-0001,0002,0003,0004,0006,0008,0012,0021`; план `.arc-loop/arcs/arc-000037/loops/loop-000001/turns/turn-000001/plan.json`; ни одна оценка арки его не цитирует (`assessments: []`, оценка 37 опирается на run-000002); первичные файлы в `.../runs/run-000001/{assignment,observations,result}.json`. Другие допустимые примеры FAILED/INCOMPLETE — из выборки.
- Оценки: 49 записей `arcAssessment`; 219 evidence-ссылок указывают на **56** различных result/resultSha256. Повторное цитирование одного результата для нескольких критериев — один Run/результат, не новые независимые случаи.
- `checkId` локален для Run: одинаковые `check-0001` и т.д. в разных Run — разные адреса (`arc/loop/turn/run/check`), их нельзя сливать в один случай или удваивать из-за совпадения ID. В полной выборке 26 различных локальных ID на 353 проверки-адреса; 96 различных доставок наблюдений; повторных доставок нет.
- Целостность: сверка canonical-байтов, `planSha256`, `assignmentSha256`, `observationsSha256`, counts/failedIds/unresolvedIds/status с наблюдениями и resultSha256 в оценках; любое расхождение или пропуск (например result без observations, отсутствующий assignment/plan, изменённый outcome) выводится явным кодом issue, изменённый Run помечается INCONSISTENT и не выдаётся за подтверждённый.

## 4. Выборка арок 37–43,46 на e39e47c

- Run **26**, проверок **158**; PASS **98**, FAIL **22**, INCONCLUSIVE **10**, NOT_RUN **27**, BLOCKED **1**; Run: SATISFIED **14**, FAILED **9**, INCOMPLETE **3**.
- Состав: 8 арок (`arc-000037`–`arc-000043`, `arc-000046`), целевая выборка, а не вся история (96/353); задачи и объём проверок разные, это не рейтинг качества/модели.

## 5. Сравнение 41→43

- Публикация назначения раньше наблюдения по Git (строгий предок коммита наблюдения): **41 — 2/3** (turn-1 назначение и наблюдение в одном коммите `5842398`, turn-2 `f8f8f1e`→`2568c39`, turn-3 `015a4b2`→`2631d46`), **43 — 3/3** (`dafcf98`→`9b586da`, `c477887`→`5ed782d`, `e4ef243`→`851c35f`). Это порядок публикации файлов, не время фактической передачи.
- Фактическая передача полного адреса handoff: native-записи этого не содержат (unknown); отдельный источник `docs/research/2026-12-27/arc-43-session-comparative-audit.md` устанавливает **0/3** полных адресов в фактических поручениях 41 против **3/3** в 43 (и 1/3 назначений 41 раньше handoff против 3/3 в 43). Наличие полного адреса у ревьюера — из аудита, не из `history` JSON.
- Различия: контракт — наборы критериев планов различаются (41: 15 текстов, 43: 18; changedParts `criteria`; выбранных typed measurement contracts нет с обеих сторон); среда — различаются `target`, `revision` и `instrument` (sourceSha256/gitRevision) на всех трёх Run с каждой стороны; выборка — разные арки (41 vs 43) и объём 3 Run/15 checks vs 3 Run/18 checks (changedFields `arcs`, `checks`).
- Нельзя заявлять: причинность («харнесс 43 причинно ускорил/улучшил»), выигрыш по времени (время не измерялось и разные условия/задачи), подтверждённое качество (записанные PASS/FAIL не рейтинг качества). Класс сравнения: related observational cases, unequal tasks.

## 6. Арка 39

- Оба Run (`.arc-loop/arcs/arc-000039/loops/loop-000001/turns/turn-000001/runs/run-000001` и `run-000002`) имеют по 4 PASS, status SATISFIED; оба назначения опубликованы в одном коммите с наблюдениями (**0/2** раньше).
- Отрицательный факт за зелёными 4/4: независимый неавтор нашёл в 0.33.0 дефект выбора экспорта, в 0.33.1 — зависимость через require helper (два контрпримера); исправлены в 0.33.2 и подтверждены повторной проверкой. Зафиксировано в `summary` оценки `.arc-loop/arcs/arc-000039/assessments/decision-000001/arcAssessment.json` (и в observations run-000002, research `docs/research/2026-12-25/arc-39-run-comparison-and-assignment-fit.md`).
- Вывод: зелёные PASS не доказывают отсутствие дефектов/качество; Run 2 — ретроспективное наблюдение 0.33.2 после замера, а не предварительное назначение; ранние факты сохранены.

## 7. Случай 43

- Локальный итог: `reached` (`decision-000001`, сохранён). Связано 5 вкладов → 4 различных проектных ISC: **1 confirm — ISC-39**; **3 open — ISC-48, ISC-49, ISC-40**. Все выводы записаны (allConcluded=true), pending/stale/authority/archived нет.
- Пример открытого ISC-48: текущий probe `{type: manual, check: "Дать одинаковый дефект в двух средах: сигнал отсутствует либо виден только после выдачи.", threshold: "Во втором случае исправляется момент обратной связи, а не добавляется дублирующая проверка.", tool: "Состояние средства и решение до передачи."}`; факты — PASS check-0001, check-0006 (локальный ISC-1) и check-0002 (локальный ISC-2) из turn-000003/run-000001 (наблюдения в `arc-000043/.../turn-000003/runs/run-000001/observations.json`); недостающая проба/продолжение из review-832150: missing = две сравнимые среды с одним дефектом (сигнал отсутствует vs поздно виден) и наблюдаемое изменение момента доставки у агента; continuation — наблюдать решение и доставку до handoff на естественном сравнимом случае. Аналогично ISC-49 (missing: наблюдаемые решения агента на сравнимых случаях narrow/remove/leave-alone с границами владельца) и ISC-40 (missing: первичное наблюдение решений агента на разных развилках, а не чтение CTA/guide).
- Слои возможности (native, снимок e39e47c, версия пакета 0.36.4): **availability** — в дистрибутиве есть `@arc-loop/harness-improvement` 0.1.1 (guide `harness-change-guide`, sensor `harness-repetition-sensor`), bundled=true, defaultTool=false, projectState=not_connected (по умолчанию не подключён; arc-loop.tools.json отсутствует); **invocation/contract** — в native-записях 43 нет ни выбранных typed measurement contracts, ни local measurements, ни dispatch/response, ни typed measurement observations → `not_recorded_in_native_records`; **observed application** — unknown (свободный текст наблюдений не разбирается; нужен отдельный источник, напр. трасса независимого потребителя в research); **recipient result** — recorded `reached` (локальная оценка и цитированные наблюдения; не независимая истина и не глобальное подтверждение); **transfer** — unknown (урок/ссылка/подключение не доказывают перенос на другую работу; отдельный случай нужен).
- Количество инструментов и зелёные тесты (105/107/108 и т.п.) не засчитываются вместо результатов/применения/переноса.

## 8. Случаи 40 и 46

- **40:** история оценок — одна `decision-000001: reached`; linked criteria: confirmed `ISC-23, ISC-52, ISC-41`, retained `ISC-8` (open/pending/authority/stale/archived нет); availability — снимок 0.36.4, 6 доступных пакетов средств (release-evidence и isa-quality активны по умолчанию, остальные not_connected); invocation/contract — `not_recorded_in_native_records`; observed application — unknown; recipient result — recorded reached; transfer — unknown.
- **46:** история оценок сохранена: `decision-000001: open` → `decision-000002: reached` (прежний open не стёрт); latest reached; linked criteria: 6 различных ISC, все `retained` (`ISC-52, ISC-12, ISC-45, ISC-41, ISC-14, ISC-37`), подтверждённых/открытых/authority/pending нет; availability — та же картина 0.36.4; invocation/contract — not_recorded_in_native_records; observed application — unknown; recipient result — recorded reached; transfer — unknown.
- Ни для 40, ни для 46 native-записи не доказывают фактический вызов/применение или перенос; наличие инструментов и зелёные тесты — не эти результаты.

## 9. Испорченный/недостающий факт

Ожидается хотя бы: явное обнаружение изменённого outcome (RESULT_COUNTS_MISMATCH / RESULT_STATUS_MISMATCH / OBSERVATIONS_DIGEST_MISMATCH), удалённых observations при существующем result (MISSING_OBSERVATIONS, Run INCONSISTENT / ASSESSMENT_EVIDENCE_MISMATCH где применимо), отсутствующего assignment/plan (MISSING_ASSIGNMENT/MISSING_PLAN) не скрывается; verified-счётчики не равны сырым counts при повреждении; отсутствующее/неизвестное не становится подтверждением. Изменённый измеритель/контракт различается через `comparability.environment.changedFields` (`instruments`, `targets`, `revisions`) и `contract.changedParts` (`criteria`/`measurementContracts`), отдельно от `sample.changedFields` (`arcs`/`runs`/`checks`).

## 10. Воспроизводимость и границы

- Повторное чтение того же git-снимка даёт идентичный JSON; рабочее дерево и git-объекты не изменяются; `.arc-loop` не пишется; обработчики средств/измерения не вызываются; вывод не содержит абсолютных путей рабочей папки/приватных данных (пути записей относительны `.arc-loop/...`).
- Unknown/недоступное явно помечено: handoff=unknown, observed application=unknown, transfer=unknown, missing/source_not_recorded; пустая выборка → `status: insufficient`, `delta: null`; unknown revision → стабильная ошибка `UNKNOWN_REVISION`; невалидный выбор → `INVALID_ARC_ID`/`EMPTY_ARC_SELECTION`.
