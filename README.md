# Arc Loop

Инструмент для агента, который ведёт проверяемую работу над изменением продукта. Агент фиксирует желаемый результат, проверяет гипотезы и сохраняет основания решений. Следующий исполнитель может продолжить работу, не восстанавливая её из чата.

Одна команда `arc-loop`, [один skill](src/skills/arc-loop/SKILL.md) и stdio MCP. Записи принадлежат рабочему проекту (`.arc-loop/`).

## Начать работу

Нужны Node ≥22.18, совместимый npm и локальная POSIX-файловая система. Пакет распространяется из Git-тегов; в npm registry его нет.

[**Установка CLI, skill и MCP**](docs/installation.md) · [История версий](CHANGELOG.md)

В корне проекта после установки:

```sh
npm exec -- arc-loop prepare
```

Команда показывает замысел проекта, имеющиеся арки, память и доступные средства. Она ничего не записывает и не запускает. При глобальной установке вместо `npm exec -- arc-loop` используйте `arc-loop`.

## Пример одной арки

Задача: получатель может открыть готовый отчёт. Квитанция отправки сама по себе этого не доказывает.

В новом проекте сначала владелец или делегированный участник записывает действующую ISA, затем открывает арку с явным вкладом в её активный критерий:

```sh
npm exec -- arc-loop vision record --payload '{"schemaVersion":1,"version":"vision-000001","name":"Report access","phase":"initial","idealState":{"l1":"Recipient can read the full report.","l2":"Recipient opens the report.","l3":"Recipient can read the report."},"jobs":"Author needs a trustworthy report.","problem":"Request acceptance is not report access.","vision":"Recipient opens the report and reads it.","outOfScope":"Delivery infrastructure.","language":"Report, recipient, request.","principles":"Observe the recipient.","constraints":"No secrets in records.","criteria":[{"id":"ISC-1","criterion":"Recipient opens the report.","probe":{"type":"manual","check":"Open the report as the recipient.","threshold":"The report content is visible.","tool":"Recipient browser"}}],"fog":[],"milestone":{"name":"Readable report","criteria":["ISC-1"],"context":"First recipient result."},"testStrategyContext":"Manual recipient check.","decisions":[],"verificationContext":"The recipient confirms content visibility.","references":"Primary report."}'
npm exec -- arc-loop arc create --ideal 'Recipient can read the report' --criteria '[{"id":"ISC-1","criterion":"Recipient opens the report"}]' --vision '{"version":"vision-000001","contributions":[{"arcCriterionId":"ISC-1","visionCriterionId":"ISC-1"}]}'
npm exec -- arc-loop arc plan arc-000001 --question 'Can the recipient read it?' --prediction '{"goal":"Readable report","observation":"Request accepted","hypothesis":"Report available","alternative":"Request only queued","intervention":"Open as recipient","falsifier":"Access denied","checks":["Recipient opens the report"]}'
```

Если ISA уже записана, `vision show` возвращает её текущую версию, digest и активные критерии. Создание арки без действующей ISA и явного вклада в её активные критерии отклоняется с объяснением и действием восстановления; Arc Loop не создаёт ISA автоматически. Уже открытая арка без записи связи сохраняет прежние записи и может получить явное безопасное продолжение: `arc continue <arc> --vision ... --reason ...` (в MCP — `arc_continue`) добавляет append-only `visionContinuation.json`, не переписывая `arc.json`.

Дальше по тому же примеру:

1. Агент выполняет изменение. Для внешней проверки `arc assign` закрепляет предмет и ревизию до передачи. Получатель открывает отчёт; `arc observe` сохраняет фактический ответ и ссылку на источник. Подходящий локальный сенсор можно вызвать через `arc check`.
2. `arc show` и `arc verify` позволяют сверить основание. При недостающем или отрицательном факте агент меняет гипотезу или оставляет вопрос открытым.
3. `arc assess` записывает оценку всего обещания. Если арка связана с ISA проекта, агент сверяет связанный критерий через `vision compare` и записывает обоснованный вывод через `vision review` в пределах полномочий. `vision compare` и `vision review` возвращают `reassessment.nextActions` и читаемую CTA с доступным следующим действием (включая `open` с `missing`/`continuation`) даже в `--json`; подсказка ничего не запускает и не меняет ISA.

Весь путь и границы доказательства описаны в [skill](src/skills/arc-loop/SKILL.md). Точные аргументы CLI показывает `arc-loop <команда> --schema --json`, в MCP — `tools/list`.

## Средства проекта

Все шесть поставляемых bundled-пакетов (качество ISA, сверка релиза, сверка основания оценки, проектный опыт, улучшение харнесса, диагностика Effect) активны по умолчанию там, где проект не задал собственный `arc-loop.tools.json`. Проектная конфигурация остаётся авторитетной: владелец может отключить или архивировать соединение, и это решение не обходится.

Агент видит в `prepare --moment <момент>` и `prepare --all-tools` не только активные, но и неподключённые доверенные bundled-средства: состояние (`active`, `not_connected`, `unavailable`, `disabled_by_owner`, `archived_by_owner`), назначение и следующий шаг. Доверенный bundled-модуль, который лишь не подключён (или устарел после обновления поставки), исполняющий агент может сам подключить/обновить через `arc-loop tools connect <package> [--tool <id>]` (MCP `tools_connect`) в пределах полномочий — это меняет только `arc-loop.tools.json`, не импортирует и не вызывает код, не делает внешних запросов. Явный `disable`/`archive` владельца, локальные и сторонние пакеты требуют владельца (`tools add`), не обнаруживаются автоматически и не обходятся. Подключение — доступность, а не применение, подтверждение или гарантия результата.

- [Качество ISA](src/tools/isa-quality/README.md) и [сверка релиза](src/tools/release-evidence/README.md).
- [Сверка основания оценки](src/tools/outcome-review/README.md), [проектный опыт](src/tools/experience-guide/README.md), [улучшение харнесса](src/tools/harness-improvement/README.md).
- [Диагностика Effect](src/tools/effect-quality/README.md).
- [SDK для собственных средств](src/modules/tool-sdk/README.md) и [пример интеграции](integrations/arch-boundary/README.md).

## Разработка Arc Loop

[Правила разработки](AGENTS.md) · [Vision](.arc-loop/vision/versions/) · [Арки](.arc-loop/arcs/) · [Roadmap](ROADMAP.md) · [Исследования](docs/research/README.md) · [CHANGELOG](CHANGELOG.md)

Для разработки из исходников: `npm ci`, `npm run check`, `npm test`. `npm test` запускает реальную проверку сохранённых записей `.arc-loop` и реальных команд CLI через `scripts/verify-real-arcs.mjs` (без синтетических тестов и фикстур). Архив npm создаёт `npm pack`.

[MIT](LICENSE)
