# Очистка активного пути ядра Arc Loop от синтетического test suite — arc-000057

30 декабря 2026. Основание: назначение `arc-000057/loop-000001/turn-000001/run-000001`, HEAD до правок `8a9d0857dbff2e061bc4ca45bf0602c41420fc90`.

## Исходная помеха

`package.json` `scripts.test` запускал полный синтетический набор `node --test --test-concurrency=3 src/modules/*/*.test.ts src/tools/*/*.test.mjs` (54 файла) плюс в `src` лежал 55-й тест фикстуры `src/modules/project-tools/fixtures/rule-reference/contract.test.mjs`. Все 55 тестов и фикстуры `src/modules/cli/fixtures/delivery/` (10 файлов) и `src/modules/project-tools/fixtures/rule-reference/` (3 вспомогательных файла + тест) построены на искусственных disposable-проектах, сконструированных данных и фикстурах, а не на живых арках. Активные README/AGENTS/SKILL требовали `npm test`/existing tests как обязательный gate и «product tests use disposable projects». В новых рамках такие прогоны не засчитываются.

## Удалено из активного пути (68 файлов, история в Git сохранена)

- 55 синтетических тестов: 46 `src/modules/*/*.test.ts`, 8 `src/tools/*/*.test.mjs`, 1 `src/modules/project-tools/fixtures/rule-reference/contract.test.mjs`.
- `src/modules/cli/fixtures/` целиком (delivery fixture: expected-ledger.json, expected-memory.json, replay.sh, turn-000001/*, turn-000002/*).
- `src/modules/project-tools/fixtures/rule-reference/` целиком (package.json, tools.json, tools.mjs; contract.test.mjs учтён в 55).

Старые `.arc-loop` записи и реальные артефакты не переписывались. Исторические research-документы с прежними ссылками на синтетические тесты не удалялись. `scripts/acceptance/*.mjs`, `scripts/emit-*.mjs`, `scripts/arc-ready.mjs`, `tsconfig*`, schema/build/package файлы не тронуты.

## Заменено

- Добавлен `scripts/verify-real-arcs.mjs` (только реальные данные, без synthetic fixtures/мутаций/ловушек/искусственных Unknown):
  1. Читает все реальные записи `.arc-loop` (на момент проверки 840 файлов, 12 видов: 47 arc, 48 vision, 69 criterionReview, 62 arcAssessment, 62 loop, 80 plan, 144 assignment, 142 observations, 142 result, 20 decision, 15 lesson, 9 arcCriteria): `parse` (duplicate-key контроль), Effect `validate` по живой схеме, побайтовая каноничность `bytes(value) === raw`.
  2. Проверяет реальные связи и digest: `loop.arcSha256`, `plan.loopSha256`, `assignment.planSha256`, `observations.assignmentSha256`, `result.assignmentSha256/observationsSha256`, счётчики/`failedIds`/`unresolvedIds` по фактическим observation, `decision.resultSha256`, `arcAssessment.evidence.resultSha256`, `criterionReview` visionBase/conditionSha256/facts (result SHA и точное observation), цепочку previous SHA у vision.
  3. Выполняет реальный CLI: `vision show` (текущая версия и digest против файла), `vision show vision-000047`, `vision show --isc ISC-62`; `history case` для реальных `arc-000020`, `arc-000056`, `arc-000057` (integrity `ok`, issues `[]`, фактические assessment/linkedCriteria); `arc verify arc-000020 --address arc-000020/loop-000001/turn-000001/run-000001` (реальная HISTORICAL-квитанция, точное совпадение assignment/observations/result с файлами) и реальный отказ `AMBIGUOUS_ASSIGNMENT` без `--address`.
  4. Проверяет, что в `src` нет `*.test.ts/*.test.mjs`, удалённых fixtures и synthetic gate; `package.json` `scripts.test` = `node scripts/verify-real-arcs.mjs`.
- `package.json`/`package-lock.json`: версия `0.42.0 → 0.43.0` (SemVer minor: меняется только тестовый gate, публичный runtime API/экспорты не ломались); `scripts.test` = `node scripts/verify-real-arcs.mjs`.
- Активные инструкции и документация: `README.md` (описан реальный `npm test`), `AGENTS.md` (product verification на реальных `.arc-loop`/CLI вместо disposable tests), `src/skills/arc-loop/SKILL.md` (реальная проверка, запрет synthetic fixtures/мутаций/ловушек/ключей), `CHANGELOG.md` (0.43.0). Отдельного `docs/contract.md` в этом репозитории нет; контракт owning skill обновлён.

## Реальная проверка

- `node scripts/verify-real-arcs.mjs` → `real-arcs verification passed: 6 checks` (все 840 реальных записей валидны, все digest/связи согласованы, реальные CLI проверки прошли, активный путь чист).
- `./node_modules/.bin/tsc --noEmit` → pass (без ошибок).
- `npm test` не запускался в соответствии с указанием; выполнена замена скрипта и прямой запуск `scripts/verify-real-arcs.mjs`.
- Реальные `.arc-loop` файлы не изменялись (840 до/после, только чтение); `git status` изменений в `.arc-loop` нет.

## Grep-контроль активного пути

Проверено: `README.md`, `AGENTS.md`, `src/skills/arc-loop/SKILL.md`, `package.json`, `docs/installation.md`, `src/`, `scripts/` (кроме исторических research-документов и CHANGELOG-истории) не содержат ссылок на удалённые `*.test.ts/*.test.mjs`, `fixtures/delivery`, `fixtures/rule-reference` и не требуют `node --test src/...`; `package.json` `scripts.test` содержит только `node scripts/verify-real-arcs.mjs`. Исторические `docs/research/**` сохраняют прежние ссылки как архив и не являются активными инструкциями.
