# 47 · Инженерный контроль: отказ до вызова vs неизвестный исход после dispatch

Срез: `e4048a1c96d35d0402df59edc9215ba968188636`. Node v26.13.1, установленный `effect@4.2.1`.
Изолированный потребитель, без изменений продукта. Ниже — переносимые пробы и обезличенные результаты. При повторе исходного сценария совпали все сохранённые снимки `afterFirst` и результат адаптера ошибок. В дополнительной пробе `error-shapes.mjs` исправлен вызов: `encodeUnknownSync` принимает схему, затем значение, а не экземпляр вместо схемы.

## Итог

**Факт:** на срезе есть воспроизводимый случай ошибочного различения. Отказ **до вызова обработчика провайдера** (загрузка модуля, проверка входа, наличие экспорта) происходит **после** записи `dispatch`, поэтому назначение становится `OUTCOME_UNKNOWN`, повтор того же назначения блокируется, хотя внешний код сенсора не вызывался.

**Факт:** `arc check` определяет `OUTCOME_UNKNOWN` при наличии `dispatch.json` без сохранённого ответа: [arc-actions/index.ts:98-105](https://github.com/VanDalkvist/arc-loop/blob/e4048a1c96d35d0402df59edc9215ba968188636/src/modules/arc-actions/index.ts#L98-L105). `claim` пишет `dispatch` до `tools.invoke`: [evidence-delivery/index.ts:110-120](https://github.com/VanDalkvist/arc-loop/blob/e4048a1c96d35d0402df59edc9215ba968188636/src/modules/evidence-delivery/index.ts#L110-L120). Внутри `tools.invoke` до настоящего вызова `fn` выполняются `active`, проверка/декодирование входа, динамический `import`, повторный `active` и проверка экспорта: [project-tools/index.ts:363-381](https://github.com/VanDalkvist/arc-loop/blob/e4048a1c96d35d0402df59edc9215ba968188636/src/modules/project-tools/index.ts#L363-L381). `delivery` в `arc show` вычисляется из тех же файлов: [inquiry/index.ts:331-340](https://github.com/VanDalkvist/arc-loop/blob/e4048a1c96d35d0402df59edc9215ba968188636/src/modules/inquiry/index.ts#L331-L340).

**Штатный API Effect 4.2.1:** для повторной самописной кодировки кода ошибки в тексте и трёх копий его разбора (`operation.ts:11-12`, `cli/project-tools.ts:52-53`, `prepare/index.ts:15-18`) минимальный подходящий вариант — `Data.TaggedError`; `Schema.TaggedError` нужен только если форма ошибки должна проходить Schema-проверку/кодирование. В 4.2.1 оба дают `Error` с `_tag` и полями; `failure()` уже сначала читает `.code`, поэтому для типизированного отказа регулярка не нужна. Проверено на установленном пакете: обычный `Error("OUTCOME_UNKNOWN: ...")` после правки текста даёт код `INVALID_INPUT`, теговый сохраняет `MISSING_PROVIDER_EXPORT`; `.message` нужно объявить/задать (иначе пусто), `cause` тоже нужно объявить или присвоить. Это **не** исправляет границу dispatch и не заменяет порядок записи.

## Воспроизводимая проба (факты)

Изолированный потребитель в во временном каталоге: свой синтетический пакет `@fixture/sensor` в `node_modules`, свой файл-цель, свой `.arc-loop`; импортируется точный код среза из `src` снимка. `describe/add` пакета проходит, план выбирает measurement contract, запускается реальный `createActions.check` (локальный measurement-путь).

| Сценарий (сбой до/во время вызова) | Первый `check`: ошибка / вызовов обработчика / `dispatch` / `delivery` | Что это значит |
|---|---|---|
| `missing-helper-import`: entry импортирует отсутствующий `./helper.mjs` | `ERR_MODULE_NOT_FOUND` / 0 / true / `OUTCOME_UNKNOWN` | Модуль не загрузился, обработчик не вызывался, но назначение уже «неизвестно» |
| `missing-export`: entry не экспортирует `observe` | `MISSING_PROVIDER_EXPORT` / 0 / true / `OUTCOME_UNKNOWN` | Проверка экспорта стоит после `claim` |
| `invalid-payload-from-contract`: `contract.input` вернул неверную форму | `INVALID_TOOL_INPUT` / 0 / true / `OUTCOME_UNKNOWN` | Проверка входа `invoke` стоит после `claim` |
| `preclaim-revision-mismatch`: файл изменён до `capture` | `MEASUREMENT_REVISION_MISMATCH` / 0 / false / `NOT_STARTED` | Отказ **до** записи dispatch корректен: после восстановления файла то же назначение успешно |
| `handler-throws-after-effect`: обработчик вызван и бросил | ошибка обработчика / 1 / true / `OUTCOME_UNKNOWN` | Ложнопохожий случай: неизвестный исход **обязан** остаться; в логе обработчика `dispatchSeen:true` |
| `handler-throws-provision-code`: обработчик бросил текст `MISSING_PROVIDER_EXPORT: ...` | та же ошибка / 1 / true / `OUTCOME_UNKNOWN` | Классификация по коду/тексту ошибки после вызова недопустима |
| `success`: штатный обработчик | нет / 1 / true / `RECORDED` | Контроль успешного пути; `response/result` записаны |

Для `missing-helper-import` после первого отказа добавлен `helper.mjs`. Хэш привязки сенсора не изменился (`9690ca2eef6fcc4f24560507da304890514233cee9f1d8d2ea34bc5f879c244f`: в него входят manifest/tools/entry/contract, но не импортируемый helper). Тем не менее повтор **того же назначения** сразу даёт `OUTCOME_UNKNOWN: no durable response; do not retry the effect` и 0 вызовов; новое назначение с другим `sample` после починки проходит успешно (1 вызов). Одновременно `store.put` не заменяет `dispatch.json`: [artifact-store/index.ts:55-81](https://github.com/VanDalkvist/arc-loop/blob/e4048a1c96d35d0402df59edc9215ba968188636/src/modules/artifact-store/index.ts#L55-L81).

Проба повторных кодов ошибок: обычный `Error` с префиксом `OUTCOME_UNKNOWN` даёт код `OUTCOME_UNKNOWN`, с переписанным текстом — `INVALID_INPUT`; `Schema.TaggedError`/`Data.TaggedError` с полями `code/message/detail/cause` сохраняют `code` после правки текста, остаются `Error`, сохраняют `cause` и читаются тем же `failure()`.

## Гипотеза и место минимальной правки

**Гипотеза (проверена только на временной копии `slice-fix`, это не продуктовая реализация):** граница должна проходить внутри `project-tools.invoke` непосредственно перед вызовом `fn`, после всех проверок, и только тогда вызывать `claim` (запись `dispatch`). Минимальные места:
- `src/modules/project-tools/index.ts:363-381`: необязательный `beforeCall`/callback после проверки экспорта и сборки контекста, прямо перед `await fn(...)`;
- `src/modules/evidence-delivery/index.ts:118-120`: передать `claim` в `tools.invoke` вместо вызова `claim?.()` до него;
- `src/modules/arc-actions/index.ts:102-104`: сам callback можно оставить как есть; он начнёт писать `dispatch` только на границе вызова. Публичный путь `tools call` и SDK нужно проверить отдельно.

**Что минимальная правка не исправляет:** дублирование разбора кода ошибки (это отдельный TaggedError-кандидат), недоступность договора, и главное — не даёт права повторять неизвестный исход. `Result`, `Scope`, `Effect.retry`, `Schedule` не заменяют персистентную запись `dispatch` и не различают фазы до/после внешнего вызова; `Workflow/SQL` создали бы вторую историю.

**Контрфактический замер в temp-копии:** `missing-helper-import`, `missing-export`, `invalid-payload-from-contract` стали `NOT_STARTED`, `dispatch:false`, 0 вызовов; после добавления helper то же назначение успешно (`RECORDED`, 1 вызов, `dispatchSeen:true`). `handler-throws-*` остались `OUTCOME_UNKNOWN`, `dispatch:true`, 1 вызов, `dispatchSeen:true`; успешный путь и preclaim-контроль не изменились.

## Что измерять до/после и как не получить ложный выигрыш

Измерять на **том же** `arc check` локального measurement-назначения, с тем же синтетическим провайдером и контрактом, а не на `tools call` (там нет dispatch) и не на смене `sample`: число реальных вызовов обработчика (0 для отказа до вызова), наличие `assignment/dispatch/response/result`, `delivery` в `arc show`, код/сообщение первой ошибки, повтор того же адреса после устранения причины, `dispatchSeen` внутри обработчика, контроль `handler-throws-*` (должен остаться `OUTCOME_UNKNOWN`).

Ловушки ложного выигрыша:
1. Заменить текст ошибки на `TaggedError` и назвать это исправлением: `dispatch` и `OUTCOME_UNKNOWN` не меняются.
2. Перенести `dispatch` после `await tools.invoke`: тогда бросок/обрыв внутри обработчика не оставит dispatch, и повтор создаст второй внешний вызов; контроль `handler-throws-*` и `dispatchSeen:true` это ловит.
3. Разбирать код/текст ошибки после вызова: обработчик может сам бросить `MISSING_PROVIDER_EXPORT` после побочного эффекта (сценарий `handler-throws-provision-code`); важна позиция границы, а не форма ошибки.
4. Считать успехом новое назначение с другим `sample` или ручное удаление dispatch: проверять именно то же назначение и отсутствие ложного dispatch до вызова.
5. Сравнивать разные пути/условия или цитировать ускорение без сопоставимого времени: здесь время не измерялось, заявлять выигрыш во времени нельзя.

## Пределы

Синтетический провайдер и изолированный потребитель, не настоящие пакеты сенсоров; проверен только локальный measurement-путь `createActions.check`, не MCP/CLI-процесс, не `observe`-путь и не SIGKILL/восстановление (существующий `scripts/acceptance/effect-recovery.mjs` не запускался). Temp-копия `slice-fix` — только контрфактическая проверка гипотезы. В checkout ничего не менялось; все чтения среза сделаны через `git show/archive` на `e4048a1...`.

## Как повторить и что не следует из результата

[Арка 47](../../../../.arc-loop/arcs/arc-000047/arc.json) · [граница выбора Effect](../effect-before-custom.md). **Не переносить запись dispatch за импорт без отдельной проверки.** Ноль вызовов обработчика не доказывает отсутствия внешнего действия: модуль провайдера может выполнить работу при импорте и затем бросить ошибку. Контроль для следующей проверки — такой модуль с локальным счётчиком; повтор не должен удвоить действие. Отдельно проверять безопасный отказ валидации до импорта. Это ограничение гипотезы, не пройденный тест.

Из корня репозитория с установленными зависимостями снимка, Node 26.13.1 (сценарии создают одноразовые каталоги):

```sh
set -eu
p=docs/research/2026-12-26/arc-47-dispatch
t=$(mktemp -d)
git archive e4048a1c96d35d0402df59edc9215ba968188636 src package.json | tar -x -C "$t"
ln -s "$PWD/node_modules" "$t/node_modules"
cp "$p"/*.mjs "$t/"
node "$t/probe.mjs"
node "$t/error-adapter.mjs"
node "$t/error-shapes.mjs"
```

[Исходный вывод](probe-output.json) · [после экспериментального переноса границы](probe-output-fixed.json) · [адаптер ошибок](error-adapter-output.json). Пути обезличены. Для второго варианта только в одноразовом снимке передать `claim` третьим аргументом `tools.invoke` вместо прямого вызова, добавить в `invoke` параметр `beforeCall?: () => void`, собрать контекст и вызвать `beforeCall?.()` непосредственно перед `fn(payload, context)`. Сравнивать действия, а не случайные пути и хеши окружения. В рабочий продукт изменение не внесено.
