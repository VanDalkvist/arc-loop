# Arc 56 · Продолжение после локального reached

30 декабря 2026 · база `main` `f6c30a5` (план `3773e08`, назначение `d63f201`) · `arc-000056` · Vision `vision-000047` (pinned, не менялась) · проверка только на реальных арках.

## Наблюдаемый дефект

На реальных данных `arc-loop-audit` (frozen-копии `.arc-loop` из неизменяемых Git-архивов; оригиналы не изменялись):

- `d24620b` (Vision-000003): `vision compare arc-000020 --json` дал `reassessment = {pendingCriterionIds: [], openCriterionIds: ["ISC-8"], allConcluded: true}`, но без `cta` и без `nextActions`; `missing` и `continuation` из `review-198342` лежали только глубоко в `distinct[ISC-8].conclusion`.
- `arc show arc-000020 --json`: `cta` отсутствовал, потому что подсказка строилась только для `pending`/`stale`, а `open` при пустом `pending` не считался. `vision review arc-000020` (точный повтор `review-198342`) возвращал только результат без `cta`.
- `809404f` (Vision-000004, реальное продолжение Arc21): `vision compare arc-000020 --json` по-прежнему показывал `open: ["ISC-8"]` без `cta`; `arc-000021` уже имел план и назначение `arc-000021/loop-000001/turn-000001/run-000001` (`292046f`/`809404f`).

## Что изменено

- `review.reassessment` и сводка `compareArc`/`arc list` несут машинно-читаемое `nextActions`: для `open` — `visionCriterionId`, `reviewId`, `missing`, `continuation` и `action: "recover-missing-fact"`; для `authority` — `question` и `action: "owner-decision"`; для `pending`/`stale` — причину `reason` и `action: "review"`.
- `vision compare` и `vision review` прикрепляют нативную CTA (Incur) в любом режиме, включая `--json` без `--full-output` (тогда `cta` на верхнем уровне; с `--full-output` — `meta.cta`; в MCP — `_meta.cta` и текст). При `open` CTA содержит `missing`/`continuation`, что делать дальше (добрать доступный факт в том же разрешённом поручении или зафиксировать явную границу с условием возврата; сверить существующие обещания через `arc list`), и команды чтения. Подсказка ничего не запускает и не меняет ISA.
- `arc show` и `arc assess` считают `open`/`authority` незавершёнными условиями и показывают `missing`/`continuation`; `arc list` и `history case` отражают `nextActions`; справка команд, `SKILL.md` и README согласованы.
- SemVer `0.42.0`, `CHANGELOG.md`; исторические записи, планы и назначения не переписывались.

## Проверка реального пути

Проверено текущим исходным CLI/MCP на frozen-копиях реальных данных (без синтетических тестов и без полного `npm test`):

- `d24620b` (Arc19/20): `vision compare arc-000020 --json` вернул `reassessment.nextActions = [{visionCriterionId: "ISC-8", status: "open", action: "recover-missing-fact", reviewId: "review-198342", missing: "...", continuation: "..."}]` и `cta.commands = ["arc-loop arc show arc-000020", "arc-loop arc list"]`; `arc show arc-000020 --json` вернул `cta` с `missing`/`continuation`; точный повтор `vision review` вернул существующий `review-198342` (`idempotent: true`, `visionChanged: false`) с `nextActions` и CTA, sha256 всех файлов копии до/после совпали.
- `809404f` (реальное продолжение Arc21): `vision compare arc-000020 --json` показывает `open: ["ISC-8"]`, `nextActions` и CTA; `arc show arc-000021 --json` показывает pending return `arc-000021/loop-000001/turn-000001/run-000001` и доступные шаги; MCP `vision_compare` вернул те же команды в `_meta.cta` и текст с `missing`/`continuation`.
- `npx tsc --noEmit` прошёл; независимое ревью и оценка арки — отдельным шагом.

## Границы

Синтетические тесты, фикстуры и полный suite не запускались по указанию владельца; проверка выполнена на реальных `arc-loop-audit` данных. Живой checkout `arc-loop-audit` менялся параллельно (Vision-000005–000007), поэтому использованы неизменяемые Git-архивы `d24620b` и `809404f`; оригиналы не изменялись. Тег `v0.42.0` не публиковался.

## Исправление после независимого ревью (0.43.1)

`stable-core-review` вернул FAIL по `fa9088e` (2 блокера), исправлено на `b2b1520`:

- Пока локальная оценка арки не записана (`reassessment.assessment === null`), `pending`-условия имеют `action: "assess"` (не `"review"`); `vision compare` не предлагает `vision review` (он падает `NO_ARC_ASSESSMENT`), а ведёт к `arc show` (pending returns/наблюдения) и `arc assess`. `vision review` в CTA появляется только после записи локальной оценки. Проверено на реальной Arc21 (`49b1871`): `nextActions = [{visionCriterionId: "ISC-9", status: "pending", action: "assess", reason: "Оценка арки ещё не записана."}]`, CTA `["arc-loop arc show arc-000021", "arc-loop arc assess arc-000021 --judgement <judgement>"]`; фактический вызов `vision review arc-000021` возвращает `NO_ARC_ASSESSMENT`.
- Убран пинг-понг `vision compare ↔ arc show`: при `open` обе команды ведут к `arc list` (сверка существующих обещаний/продолжение), при оценённом `pending`/`stale` — к `vision review --payload`, при `authority` — к `vision show --isc`, при отсутствии оценки — к `arc show`/`arc assess`; взаимные чтения из CTA удалены. Проверено на frozen Arc19/20 (`d24620b`, `open ISC-8`): compare, arc show и точный повтор `vision review` дают `cta.commands = ["arc-loop arc list"]` с `missing`/`continuation` в описании и `reassessment.nextActions`.
- `vision compare` и `vision review` теперь имеют output-схему и отдают MCP `structuredContent`; `scripts/acceptance/intent-transfer.mjs` (активный потребитель) читает `structuredContent ?? JSON.parse(content[0].text.split("\n\n")[0])`; grep остальных активных потребителей (`scripts/acceptance/actions.mjs`, `experience.mjs`, `harness-improvement.mjs`) не нашёл других MCP-разборов с CTA у этих команд.
- Проверка: `npx tsc --noEmit`, `node scripts/verify-real-arcs.mjs`, реальные CLI/MCP на Arc19/20 (`d24620b`) и Arc21 (`49b1871`); синтетические тесты не запускались.
