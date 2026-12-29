# Арка 51 · ISC-6: генерация входов для run/arc-outcome, оракул и мутанты

> **Исторический отчёт (прежние условия).** Составлен при прежнем плане loop-000001/turn-000002 и Vision 45, до Vision 46 decision 60 и действующего плана loop-000002/turn-000001. Сравнительные прогоны A/B/C, искусственные мутанты и sweep'ы seed — исторические пробы под прежними условиями; они не являются измерениями по действующему плану, не повторяются и не переиспользуются как свежая приёмка. По действующему условию ISC-6 существующий самописный генератор отсутствует, новой потребности нет, поэтому существенные проверки run/arc-outcome сохранены без новой генерации и тестового стенда.

29 декабря 2026 · checkout `6276d3f` (main) · Arc Loop 0.40.1 · установленный Effect **4.2.1** (`node_modules/effect/package.json`) · Node **v26.13.1**. Свежие измерения на текущей ревизии для `arc-000051` / `ISC-6`. Производственный код, `package.json`, `.arc-loop`, другие docs не изменялись; коммитов и push нет. В checkout одновременно присутствовало незакоммиченное изменение `src/modules/artifact-store/index.ts` другого исполнителя — оно не читалось как результат этой работы и не трогалось. Хэши моих целевых файлов: `src/modules/run/index.ts` — `3767a99353edd18adb227902213d555ac047ff23b8b0e3b80635d0ae05e51c32` (432 строки), `src/modules/arc-outcome/index.ts` — `223f7c0e2b7d17a8ebcbb079c9d1ab4c7983582354c28729aed1b6a463670444` (377 строк).

## Что прочитано и границы

Прочитаны `AGENTS.md` Projects Home/проекта, `docs/research/2026-12-29/arc51-effect-scope-addendum.md`, `docs/research/2026-12-29/effect-capability-arcs.md` (раздел 3/C), `docs/research/2026-12-28/arc-loop-effect-opportunities.md` (раздел 2), `.arc-loop/arcs/arc-000051/arc.json`, `src/modules/run/index.ts`, `src/modules/arc-outcome/index.ts`, `src/modules/records/schema.ts`, `src/modules/inquiry/index.ts` (вызов `observeCoverage`), `src/modules/arc-outcome/arc-outcome.test.ts`, `src/modules/inquiry/evidence.test.ts`, а также `node_modules/effect/dist/Arbitrary.d.ts` установленной 4.2.1. Уточнение владельца (Vision 45, `turn-000002`) учтено: не доказывать превосходство Effect бенчмарками/дублирующими тестами/новой инфраструктурой; минимальный контроль и повторное использование существующих проверок.

## Свойства и независимый оракул

Зафиксированы до запуска из обещания, не из реализации:

1. `observeCoverage(assignment, digest, observations)` — бинарный допуск: наблюдения принадлежат тому же `arcId/loopId/turnId/runId` и имеют `assignmentSha256 === digest`; иначе `ASSIGNMENT_MISMATCH`.
2. Наблюдаемые ID — точная биекция назначенных `assignment.checks[].id`: чужой ID → `UNEXPECTED:<id>`, повтор → `DUPLICATE:<id>`, отсутствующий → `MISSING:<ids>`.
3. Успех: счётчики всех пяти исходов; `failedIds` — только `FAIL`; `unresolvedIds` — `INCONCLUSIVE/BLOCKED/NOT_RUN`; оба списка в каноническом порядке ID независимо от порядка входа.
4. `assess`: `FAIL` → `FAILED`; иначе любой unresolved → `INCOMPLETE`; все `PASS` → `SATISFIED`, и это **не** `reached`.
5. Приёмка `arc-outcome`: `reached` допускается, только если каждый критерий подкреплён цитируемым `PASS`; каждый прогон, дающий `PASS`-цитату, цитирует `PASS` по всем своим назначенным проверкам (нельзя склеивать частичные прогоны). `SATISFIED`-прогон сам по себе оставляет вердикт `unknown`.

Оракул написан отдельно от проверяемой реализации (частотный словарь и классификация нарушений в тестовом скрипте, не вызовы внутренних хелперов). Для смешанных дефектов оракул принимает любой код из присутствующих классов, не фиксируя порядок сканирования реализации.

## Мутанты

- **M1 `mutantAllowsDuplicate`**: копия `observeCoverage` без проверки `seen.has(id)` (дубликаты считаются).
- **M2 `mutantSkipsMissing`**: копия без проверки `missing.length` (неполное наблюдение принимается).
- **M3 `admitM3`**: `admitNew` с сохранённой проверкой покрытия критериев, но без цикла полноты по каждому прогону (склейка частичных образцов → ложный `reached`).
- **M4 `admitM4`**: `admitNew` без проверки покрытия критериев (ложный `reached` по одному `PASS`).

Мутанты существуют только в одноразовых копиях/скриптах эксперимента; production-файлы не редактировались.

## Сравнение A / B / C (свежие измерения)

| | A: существующие ручные проверки | B: простой native исчерпывающий конечный контроль | C: `Arbitrary.schema` + `checkEffect` (Effect 4.2.1) |
| --- | --- | --- | --- |
| Где | `src/modules/inquiry/evidence.test.ts:73-121`, `src/modules/arc-outcome/arc-outcome.test.ts` | `/tmp`-скрипт: 2 назначенных ID + 1 чужой × 5 исходов, длины 0..3 + 5 несовпадений identity/digest = 3622 случая | `/tmp`-скрипт: `Schema.Struct` с `mismatch` (7 литералов) и массивом `{id: 4 литерала, outcome: 5 литералов}` |
| M1 дубль | ловит: мутация в копии checkout валит `evidence.test.ts:78` («Missing expected exception … /DUPLICATE:check-0001/», 6 тестов: 5 pass / 1 fail) | ловит на случае 253 (`len=3 #5`: `check-0002 PASS, check-0001 PASS, check-0001 PASS`; мутант `Success`, оракул `DUPLICATE:check-0001`), 1.35 ms до первого | ловит при `seed:42, runs:300, size:6`: `Falsified` на 205-м прогоне, `shrinks:1`; `shrunkInput` `[{check-0001 BLOCKED},{check-0002 BLOCKED},{check-0002 NOT_RUN}]`; replay `[0,"42",204,4,[4],"ReturnedFalse"]` даёт тот же `shrunkInput` за 1 прогон; исправленный код на этом replay → `ReplayMismatch`; **но** sweep seed 1..10: seed 5 → `Passed` (300 прогонов, мутант не пойман), остальные 9 — `Falsified` на 140–276 |
| M2 пропуск | ловит: мутация валит `evidence.test.ts:77` («Missing expected exception … /MISSING:check-0001/», 5 pass / 1 fail) | ловит на случае 7 (`len=0`: пустой набор; мутант `Success`, оракул `MISSING:check-0001,check-0002`), 0.07 ms | `Falsified` на 4-м прогоне seed 42, `shrinks:0`, `shrunkInput.checks=[]`, replay `[0,"42",3,0,[],"ReturnedFalse"]`; sweep seed 1..10 ловит все (2–40 прогонов); исправленный код на replay → `ReplayMismatch` |
| M3 ложный `reached` (частичные прогоны) | ловит: мутация без per-run цикла валит `arc-outcome.test.ts:126` и `:287` («Missing expected exception /ARC_PLAN_NOT_EVIDENCED…»), 5 pass / 2 fail | табличный контроль на реальных receipt-фикстурах: оракул `false`; production `ARC_PLAN_NOT_EVIDENCED`; мутант `reached` | не строился: требует store/receipt-связности, `Schema.Array` без кастомной связки даёт независимые identity |
| M4 ложный `reached` (без критериев) | ловит: мутация валит `arc-outcome.test.ts:95-96` и `:230`, 5 pass / 2 fail | фикстура: оракул `false` по одному критерию; production `ARC_CRITERIA_NOT_EVIDENCED`; мутант `reached` | не строился по той же причине |
| Исправленный/текущий вариант | все 7 тестов `arc-outcome` (1.79 s) и 6 тестов `evidence` (2.69 s) проходят; PASS-прогон `SATISFIED`, `overview.verdict=unknown`; полный `PASS`-прогон даёт `reached` | 3622 случая, 0 расхождений, 6.04 ms; перестановки `[check-0002 FAIL, check-0001 INCONCLUSIVE]` дают одинаковый результат (`failedIds=["check-0002"]`, `unresolvedIds=["check-0001"]`); `assess` = `SATISFIED/FAILED/INCOMPLETE` | production seed 42: `Passed`, 300 runs, 0 discards, 3.33 ms (повтор 1.56 ms); повтор seed42 детерминирован (`Passed`) |
| Seed / shrinking / replay | нет seed/shrink: фиксированные фикстуры; воспроизведение — повторным запуском | детерминированный перебор: воспроизведение по номеру случая (253 / 7); shrinks не нужен | seed есть; shrinking 0–1; replay-токен воспроизводит `shrunkInput`, но `Arbitrary.d.ts:176` прямо пишет «Replay compatibility is not guaranteed across releases of this unstable module» |

C дополнительно: `Arbitrary.schema(recordSchemas.observations)` успешно выводится (`recordSchemas` — реальная схема), но 10 сэмплов при seed 42 дали **0/10** совпадений identity/digest с фиксированным assignment — для пар «assignment+observations» всё равно нужна ручная связка/модель; сам вывод `Arbitrary.schema` и `checkEffect` помечен `@stability unstable` (`node_modules/effect/dist/Arbitrary.d.ts:418` и `:821`, `sampleEffect` `:792`, комментарий о replay `:176`).

## Решение и обоснование

**Оставить существующие проверки (A); не добавлять постоянных тестов с генерацией и не использовать `Arbitrary/checkEffect` в постоянных тестах.** Production-код и тестовые файлы не изменены; добавлен только этот отчёт.

Основание по фактам:

- Существующие ручные тесты уже ловят все четыре существенных мутанта (M1–M4) и дешевле любого нового постоянного слоя: отдельные целевые фикстуры в `evidence.test.ts` и `arc-outcome.test.ts` падают на мутантах без нового кода.
- `Effect Arbitrary/checkEffect` не устраняет доказанную повторяющуюся ручную работу: нужна отдельная модель/связка identity (реальная схема наблюдений даёт 0/10 совпадений), оракул всё равно пишется вручную, а API помечен unstable и replay не гарантирует совместимость между версиями. При фиксированном бюджете 300 прогонов seed 5 **пропустил** M1 (`Passed`), тогда как детерминированный B ловит его за 253 случая/1.35 ms; при этом C не дешевле B по времени (сопоставимые миллисекунды на 300 прогонов против 6 ms на 3622 исчерпывающих случаев) и не покрывает M3/M4 без дополнительной store-инфраструктуры.
- B (native исчерпывающий контроль) полезен как различающий эксперимент и даёт полное покрытие конечной модели за 6 ms, но добавление его в постоянный набор дублировало бы уже существующие целевые проверки и добавляло обслуживаемый оракул — по уточнению владельца (не дублировать тесты/не добавлять инфраструктуру) он остаётся в отчёте как falsifier, а не новым постоянным тестом.
- Что перестало поддерживаться в рамках ISC-6: ничего нового не добавлено в поддержку; сохраняется один простой native путь (`observeCoverage`/`assess` + существующие тесты), без второй схемы-генератора, без unstable API и без обязательных шагов для агента.

## Свежие команды и результаты

```text
node --test src/modules/run/*.test.ts src/modules/arc-outcome/*.test.ts
  → 7 tests pass, 0 fail, duration ~1794 ms (в src/modules/run/*.test.ts файлов нет; выполняются arc-outcome тесты)

node --test src/modules/inquiry/evidence.test.ts
  → 6 tests pass, 0 fail, duration ~2693 ms

node /tmp/arc51-exp-final.mjs
  → B production: 3622 cases, 6.04 ms, first=null
  → B mutantDup: caught at case 253, 1.35 ms
  → B mutantMissing: caught at case 7, 0.07 ms
  → C production seed 42: Passed 300 runs / 0 discards / 3.33 ms
  → C mutantDup seed 42: Falsified runs=205 shrinks=1 replay=[0,"42",204,4,[4],"ReturnedFalse"]
  → C mutantMissing seed 42: Falsified runs=4 shrinks=0 replay=[0,"42",3,0,[],"ReturnedFalse"]
  → C replay dup: same shrunkInput, fixed → ReplayMismatch; missing likewise
  → C seed sweep dup (1..10): seed 5 Passed, остальные Falsified 140..276
  → C actual recordSchemas.observations sample: 10 samples, 0/10 identity collisions, ~1.63 ms

node /tmp/arc51-exp-outcome.mjs
  → PASS run result SATISFIED, overview verdict unknown
  → partial combined: oracle false; production ARC_PLAN_NOT_EVIDENCED; M3 reached
  → single criterion: oracle false; production ARC_CRITERIA_NOT_EVIDENCED; M4 reached
  → complete run: oracle true; production reached decision-000001; M3 also reached

Одноразовая копия checkout в /tmp с мутантом (production checkout не менялся):
  M1 (run) → evidence.test.ts: 5 pass / 1 fail (Missing expected exception /DUPLICATE:check-0001/)
  M2 (run) → evidence.test.ts: 5 pass / 1 fail (Missing expected exception /MISSING:check-0001/)
  M3 (arc-outcome) → arc-outcome.test.ts: 5 pass / 2 fail (ARC_PLAN_NOT_EVIDENCED ожидался, не брошен)
  M4 (arc-outcome) → arc-outcome.test.ts: 5 pass / 2 fail (ARC_CRITERIA_NOT_EVIDENCED ожидался, не брошен)
```

## Негативные факты и ограничения

- Текущий production-код корректно отвергает все сгенерированные контрпримеры; найденных дефектов ядра нет, мутанты искусственные.
- C-модель — упрощённая `Schema.Struct` с литералами ID/исходов, а не полная запись `assignment/observations` (полная схема проверялась только на выводимость и сэмплирование наблюдений); replay-токен version-dependent.
- B-модель конечна: 2 назначенных ID + 1 чужой, длины 0..3, 5 исходов, 5 несовпадений identity/digest; она не покрывает schema-invalid входы (их отсекает `validate`), дубли ID в assignment (их отсекает `propose`), measurement/localCheck-проверки и запись результата.
- Для смешанных нарушений (одновременно чужой/дубль/пропуск) оракул B не фиксирует порядок кодов, принимая любой присутствующий класс; одиночные классы проверяются точно.
- Seed/shrinking/replay относятся только к C; A и B детерминированы и в seed не нуждаются. Старая проба на 250 случаев не использовалась как свежее измерение.
- Существующие тесты остаются авторитетной регрессионной защитой; отчёт не меняет их и не является оценкой ISC-6 — оценку делает ведущий/принимающий агент.
