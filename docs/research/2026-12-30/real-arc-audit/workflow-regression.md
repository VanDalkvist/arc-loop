# Регрессия интерпретации одного реального frozen-входа двумя версиями workflow (arc-000024, ISC-5)

30 декабря 2026 · только реальные данные, без синтетики · вход: неизменяемый `.arc-loop` из `arc-loop-audit@809404f9ff26be66cab3b5824dc09b90a479b000` (git archive во временную копию; оригинал не изменялся).

## Вход и версии

- Вход: 582 файла `.arc-loop`; реальные `Arc19/20` с `reached`/`decision-000001`, `open ISC-8`, `review-198342` (Arc20) и `review-108411` (Arc19) с `missing`/`continuation`.
- **0.41.1**: `cli-backups/arc-loop-audit-arc-loop-0.41.1-20261230143744.tar.gz` (фактический sha256 `8fadba6e22cc209c391ae680dca6c2c5ab9cac09349b6d1a951e4fd713ffcb9b`), распакован во временный каталог; `arc-loop/package.json` = `0.41.1`, `dist/composition/arc-loop.js --version` → `0.41.1`. `dist` совпадает с официальным архивом `arc-loop-v0.41.1.tgz` (sha256 `97f7a30da82456d0ffe7d2abb05954ac3038c3bfc7c590eb15a0304727f164d7`; release metadata: tag `v0.41.1`, `tagCommit` `946bac9f505ee7c0d9f06c649d82a656cc9e19dd`).
- **0.43.1**: установленный `<arc-loop>/.agent-tools/node_modules/.bin/arc-loop`; `--version` → `0.43.1`; `dist` побайтно совпадает с официальным архивом `arc-loop-v0.43.1.tgz` (sha256 `5fb67bfd5e203c8c68ff4bc0fd0984de197d0e9a07a04b314e4dd21014602628`; release metadata: tag `v0.43.1`, `tagCommit` `508ab09f33fa290e631ba50bd2e5e8ab94202fbc`).
- Код версий различается: `dist/modules/cli/guidance.js` — `35a55b29…` (0.41.1) против `852932fe…` (0.43.1); `dist/modules/cli/vision.js` — `23f6f014…` против `4364d106…`; `dist/composition/arc-loop.js` одинаков (`282e284d…`).
- Node v26.13.1. Обе версии запускались на одной и той же временной копии входа.

## Команды

Повтор точного `review-198342`: payload `{visionCriterionId:"ISC-8", base:{version:"vision-000003", sha256:"85303cd9e50b897cfc8714413014264b5e1135f7dbc9657d8ef8b0336798e06e"}, decisionId:"decision-000001", outcome:"open", reason, missing, continuation}` — значения `reason`/`missing`/`continuation` взяты без изменений из `.arc-loop/vision/reviews/review-198342/criterionReview.json`.

Для каждой версии (`OLD_CLI` = `node <extracted-backup>/.agent-tools/node_modules/arc-loop/dist/composition/arc-loop.js`; `NEW_CLI` = `node <arc-loop>/.agent-tools/node_modules/.bin/arc-loop`) на одной копии:

```sh
$CLI vision compare arc-000019 --json
$CLI vision compare arc-000020 --json
$CLI arc show arc-000019 --json
$CLI arc show arc-000020 --json
$CLI vision review arc-000020 --payload "$(cat review-198342.json)" --json
```

Все 10 вызовов (5 × 2 версии) завершились с exit 0; использован `--json` без `--full-output`.

## Реальные наблюдения

### `vision compare arc-000020 --json` (аналогично `arc-000019`)

- 0.41.1: ключи без `cta`; `reassessment` без `nextActions`: `allConcluded: true`, `pendingCriterionIds: []`, `openCriterionIds: ["ISC-8"]`. `missing`/`continuation` есть в `distinct[ISC-8].conclusion` (`review-198342`; для Arc19 — `review-108411`), а также в `contributions[].conclusion` (Arc20 индексы 2/3 — ISC-3/ISC-4 → ISC-8; Arc19 индексы 1/2 — ISC-2/ISC-3 → ISC-8). В `reassessment` summary, `nextActions` и `cta` их не было. Явного следующего действия и CTA нет.
- 0.43.1: добавлены `reassessment.nextActions` и top-level `cta`:
  - `nextActions = [{visionCriterionId: "ISC-8", status: "open", action: "recover-missing-fact", reviewId: "review-198342", missing: "Independent proof that the semantic reader could not access the oracle key, plus judge/reader calibration beyond the two good controls (false-pass/false-alarm agreement).", continuation: "Keep the frozen 12+2 corpus; move oracle key out of the reader accessible tree or use an encrypted/precommitted key with independent evaluator, run a second blind reader/calibration incl forced Unknown cases, and verify zero false pass/alarm before confirm."}]` (для Arc19 `reviewId: "review-108411"`).
  - `cta.commands = ["arc-loop arc list"]`; `cta.description` содержит `missing — …; continuation — …` и указывает добрать доступный факт в том же поручении или зафиксировать явную границу с условием возврата.
- `allConcluded` остаётся `true` в обеих версиях (open — это записанный вывод); в 0.43.1 open и следующий шаг явно вынесены в `nextActions`/`cta`, тогда как в 0.41.1 их не было ни в сводке `reassessment`, ни в `cta`/`nextActions`, и детали лежали только в `distinct[].conclusion` и `contributions[].conclusion`.

### `arc show arc-000020 --json` (аналогично `arc-000019`)

- 0.41.1: `position.verdict: "reached"`, `decision-000001`; `cta` отсутствует; `reassessment` без `nextActions`, `openCriterionIds: ["ISC-8"]`, `pendingCriterionIds: []`.
- 0.43.1: добавлены `reassessment.nextActions` (open `ISC-8`, `review-198342`/`review-108411`, `missing`/`continuation`) и `cta.commands = ["arc-loop arc list"]` с `missing`/`continuation` в описании. Взаимного `vision compare ↔ arc show` в CTA нет.

### Точный повтор `vision review arc-000020` (`review-198342`)

- 0.41.1: `review.reviewId: "review-198342"`, `review.outcome: "open"`, `idempotent: true`, `visionChanged: false`; `cta` отсутствует, `nextActions` отсутствует.
- 0.43.1: тот же `review-198342`, `outcome: "open"`, `idempotent: true`, `visionChanged: false`; добавлены `nextActions` open `ISC-8` с `missing`/`continuation` и `cta.commands = ["arc-loop arc list"]`.

### Изменения файлов и автоизменения

- Манифест sha256 всех 582 файлов `.arc-loop` (отсортированные `sha256sum`): до запусков, после 0.41.1 и после 0.43.1 — один и тот же `052baa807a01bd4f4992cac50d4198764d062084a3af5c0090398a3b089c80bc`; число файлов 582 → 582 → 582; diff манифестов пуст.
- Ни CTA, ни `vision compare`/`vision review` не изменили записи, не создали новых файлов и не изменили ISA самовольно.

## Положительные наблюдения

- На одном и том же реальном frozen-входе обе версии воспроизводимо дали одинаковую предметную интерпретацию (`reached decision-000001`, `open ISC-8`, те же `review-198342`/`review-108411`, `missing`/`continuation`), а различие выхода ровно в поверхностном следующем шаге: 0.43.1 показывает `nextActions`/CTA и `missing`/`continuation` в сводке, 0.41.1 — нет.
- Точный повтор `review` идемпотентен в обеих версиях (`idempotent: true`, `visionChanged: false`), все вызовы read-only (exit 0, хеши `.arc-loop` не изменились).

## Отрицательные наблюдения и границы

- Дефект 0.41.1 — не отсутствие данных, а их недоступность в сводке: `missing`/`continuation` уже лежали в `distinct[ISC-8].conclusion` и в `contributions[].conclusion` (Arc20 индексы 2/3, Arc19 индексы 1/2), но сводка `reassessment` показывала только `openCriterionIds`/`allConcluded: true`, а `cta`/`nextActions` отсутствовали; потребитель, читающий только верхний уровень `--json`, не видел следующего действия.
- В 0.43.1 поле `allConcluded: true` не переопределено (семантика «вывод записан» сохранена); оно всё ещё может ввести в заблуждение клиента, игнорирующего `nextActions`/`cta`.
- Проверен один frozen-вход (`809404f`) и один точный повтор `review-198342`; это не измерение поведения агента, переноса на новые задачи и не переоценка старых арок/ISA. Синтетические тесты/мутации не использовались.
- У companion-файла `…20261230143744.tar.gz.sha256` значение `52969b29…` совпадает с `treeSha256` релиза `v0.41.1`, а не с sha256 самого tar (`8fadba6e…`); идентичность кода 0.41.1 подтверждена сравнением распакованного `dist` с официальным архивом `arc-loop-v0.41.1.tgz`.
