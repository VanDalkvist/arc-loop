# Changelog

Изменения версий Arc Loop. Записи ниже привязаны к существующим тегам Git; подробности конкретного изменения доступны в сравнении с предыдущим тегом. Новые записи добавляются сюда, не в README. Актуальные правила работы — в [skill](src/skills/arc-loop/SKILL.md), программные контракты — в [SDK](src/modules/tool-sdk/README.md).

## Unreleased

Пока без изменений продукта.

## [0.45.0](https://github.com/VanDalkvist/arc-loop/tree/v0.45.0)

- Поставляемые bundled-средства стали настоящими средствами по умолчанию: `arcLoop.defaultTools` включает все шесть пакетов (`release-evidence`, `isa-quality`, `effect-quality`, `outcome-review`, `experience-guide`, `harness-improvement`), поэтому новые установки и проекты без собственного `arc-loop.tools.json` сразу получают их активными. Проектный `arc-loop.tools.json` остаётся авторитетным: отсутствие строки — это `not_connected`, а не запрет; `disabled` и `archived` владельца сохраняются и не обходятся. Дескрипторы пакетов объявляют честные моменты решения: `outcome-review` — `assessment`, `experience-guide` — все моменты, `isa-quality` — `planning`, `effect-quality` — `tool-choice`/`deviation`, `release-evidence` — `planning`/`assessment`/`tool-choice`/`handover`; версии пакетов и корня подняты (0.45.0), README и описания обновлены.
- Discovery перестал прятать неподключённые средства: `prepare --moment`, `prepare --tool-role/--query` и `prepare --all-tools` показывают `active`, `not_connected`, `unavailable`, `disabled_by_owner` и `archived_by_owner` с назначением (пользой), состоянием и следующим шагом. Активные карточки вызываемы; `not_connected` и устаревшие доверенные bundled-подключения несут `connect`/`afterConnect` CTA; `disabled_by_owner`/`archived_by_owner` явно помечены решением владельца без действия обхода; локальные и сторонние пакеты не сканируются и не обнаруживаются. Discovery читает только метаданные и не исполняет обработчики; возможность найти и подключить средство не зависит от уже включённого `harness-improvement`.
- Делегированное подключение для исполняющего агента: новая CLI/MCP команда `tools connect <package> [--tool <id>]` (`tools_connect`) только для доверенных bundled-пакетов поставки. Она подключает отсутствующее соединение или обновляет устаревший активный пин (сохраняя `settings`), идемпотентна, меняет только `arc-loop.tools.json` атомарно, не импортирует/не вызывает код обработчика, не делает внешних запросов и оплаты. Явные `OWNER_DISABLED`/`OWNER_ARCHIVED` и `NOT_TRUSTED_BUNDLED_TOOL` отклоняются с объяснением; локальные/сторонние пакеты остаются за владельцем через `tools add`. Живой MCP-сессии нужно переподключение после изменения; свежий CLI видит соединение сразу. Подключение — доступность, а не применение или гарантия результата.
- Skill, README, инструкция установки, AGENTS, README пакетов и `tool-sdk` README отражают делегирование и границы; `scripts/verify-real-arcs.mjs` дополнен реальными проверками discovery и вызова `outcome-review`; SemVer minor 0.44.0 → 0.45.0. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.44.0...v0.45.0).

## [0.44.0](https://github.com/VanDalkvist/arc-loop/tree/v0.44.0)

- Видение больше не опционально для арки: `arc create` на всех публичных путях CLI/MCP/домена требует действующую текущую ISA (`vision show`: точные version и sha256) и непустой явный вклад local→active ISC. Отсутствие ISA (`NO_VISION`), устаревшая версия (`STALE_VISION`), несовпадающий digest (`VISION_PIN_MISMATCH`), неизвестный локальный или проектный критерий, архивный критерий в выбранном снимке и пустой вклад отклоняются до записи с объяснением и действием восстановления; Arc Loop не создаёт ISA автоматически. Схема записей разделяет историческую v4-арку без `vision` (`historicalUnboundArcIntent`, только чтение) и полную (`completeArcIntent` с обязательным `vision`); прежние записи остаются валидными и читаемыми. Источник прежней опциональности — arc-000014 ISC-3 и коммит 012f6ad (0.21.0), отложивший требование Arc Loop в собственный AGENTS; исследование: [docs/research/2027-01-01/isa-required-arcs.md](docs/research/2027-01-01/isa-required-arcs.md).
- Явное безопасное продолжение уже открытых арок: новая append-only запись `visionContinuation.json` (`schemaVersion: 1`, `arcId`, `arcSha256`, `reason`, `vision`) и идемпотентная команда `arc continue <arc> --vision <JSON> --reason <text>` (MCP `arc_continue`) фиксируют текущую ISA и вклад без переписывания `arc.json` и циклов; проверяются `arcSha256`, текущая ISA, активные критерии и непустой `reason`; точный повтор возвращает ту же запись, другая связь — `CONFLICT`; отклоняются уже достигнутые арки (`ARC_ALREADY_REACHED`), историческая схема v2, арка с исходной связью (`ARC_ALREADY_BOUND`) и повреждённая связь. Начало новой работы (`arc plan`: новые loop/turn/plan, `arc assign`/`arc start`) на арке без действующей связи отклоняется `UNBOUND_ARC` с действием восстановления; чтение истории сохранено. Связь-продолжение видна как `visionOrigin: "continuation"` с причиной и источником в `arc show`/`arc list`, `prepare`, `vision compare`, `vision show --isc`, `history case`, `roadmap`; `vision review`/`reassessment` работают по эффективной связи, но `confirm` по-прежнему требует локальную оценку и реальные факты. Для открытых непривязанных арок `arc show`/`arc list`/`prepare` показывают `visionRecovery` и вклад в `prepare --isc` помечается `bindingOrigin`.
- Добрые подсказки вместо голого запрета: `prepare` без ISA объясняет, чего и зачем не хватает, советует взять уже работающий продукт и известную задачу за основу (не сочинять ISA за владельца), даёт конкретный вопрос владельцу при отсутствии полномочий и структурированный CTA (`cta` в JSON, `_meta.cta` в MCP) к `vision record --schema --json`, `vision record --payload` и повторному `prepare`; при существующей ISA `prepare`, `arc show` и отказы ведут к `vision show`/актуальным критериям и явной привязке (`arc continue`) без повторного создания vision. Отказы `NO_VISION`, `MISSING_VISION_BINDING`, `MISSING_VISION_CONTRIBUTION`, `STALE_VISION`, `VISION_PIN_MISMATCH`, `UNKNOWN_*`, `VISION_ISC_ARCHIVED_AT_PIN`, `UNBOUND_ARC`, `ARC_ALREADY_BOUND`, `ARC_ALREADY_REACHED`, `LEGACY_ARC_CANNOT_CONTINUE` и конфликт продолжения несут `hint` и `cta`; `arc show` для открытой непривязанной арки добавляет CTA продолжения.
- Обновлены skill, README, инструкция установки, AGENTS, CLI/MCP-описания, сгенерированная `records.schema.json` и реальная проверка `scripts/verify-real-arcs.mjs` (валидация привязок и записей продолжения, отказы создания/плана/продолжения без записи, читаемость старых записей). SemVer minor 0.43.1 → 0.44.0 (несовместимое изменение контракта в 0.x по конвенции workspace). [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.43.1...v0.44.0).

## [0.43.1](https://github.com/VanDalkvist/arc-loop/tree/v0.43.1)

- Исправление двух блокеров независимого ревью 0.42.0: пока локальная оценка арки не записана (`reassessment.assessment === null`), `pending`-условия имеют `nextActions[].action: "assess"`, а `vision compare`/`vision review` не предлагают `vision review` (он возвращает `NO_ARC_ASSESSMENT`), а ведут к `arc show` (pending returns/наблюдения) и `arc assess`; `vision review` в CTA появляется только после записи локальной оценки. Убран необязательный пинг-понг `vision compare ↔ arc show`: `open` ведёт к `arc list`, оценённый `pending`/`stale` — к `vision review --payload`, `authority` — к `vision show --isc`, без оценки — к `arc show`/`arc assess`. `vision compare`/`vision review` отдают MCP `structuredContent`; активный потребитель `scripts/acceptance/intent-transfer.mjs` разбирает и `structuredContent`, и текст с CTA-суффиксом. SKILL/справка/исследование арки 56 обновлены. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.43.0...v0.43.1).

## [0.43.0](https://github.com/VanDalkvist/arc-loop/tree/v0.43.0)

- Активный путь очищен от синтетического набора: удалены 55 синтетических `*.test.ts`/`*.test.mjs` и фикстуры/хелперы `src/modules/cli/fixtures/` и `src/modules/project-tools/fixtures/rule-reference/`; обязательный `npm test` больше не запускает synthetic suite. Вместо него `scripts/verify-real-arcs.mjs` проверяет реальные записи `.arc-loop` (все файлы проходят `parse`/Effect `validate`/канонические bytes и связи digest/count/fact), реальные `vision show` (текущая, закреплённая версия и `ISC-62`), `history case` реальных арок 20/56/57 и `arc verify` реальной квитанции с отказом на неоднозначный выбор. Старые синтетические файлы сохранены в истории Git; посторонние build/schema/acceptance-скрипты и исторические research-документы не удалялись. SemVer minor 0.42.0 → 0.43.0: меняется только тестовый gate, публичный runtime API не ломался. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.42.0...v0.43.0).

## [0.42.0](https://github.com/VanDalkvist/arc-loop/tree/v0.42.0)

- После локального `reached` связанные проектные условия с открытым выводом больше не теряют следующий шаг: `reassessment` в `arc show`, `arc list`, `vision compare`, `vision review` и `history case` несёт машиночитаемое `nextActions` (`open` с `missing`/`continuation`, `authority` с `question`, `pending`/`stale` с причиной), а `vision compare`/`vision review` прикрепляют нативную CTA в любом режиме, включая `--json` без `--full-output` (тогда `cta` на верхнем уровне; с `--full-output` — `meta.cta`). `arc show` больше не пропускает CTA при `pending: []` и `open: [ISC-8]`, `vision review` возвращает доступное продолжение. Подсказка ведёт добрать доступный недостающий факт в том же разрешённом поручении или зафиксировать явную границу с условием возврата, сверить существующие обещания через `arc list` и записать вывод через `vision review`; она ничего не запускает и не меняет ISA. SKILL, README и справка согласованы. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.41.1...v0.42.0).

## [0.41.1](https://github.com/VanDalkvist/arc-loop/tree/v0.41.1)

- Исправление после независимого возврата по 0.41.0: CLI/MCP-форма `vision review` выводится из той же `ReviewInputSchema` (`Schema.toJsonSchemaDocument` + `z.fromJSONSchema`), второй ручной список полей/исходов `reviewShape` удалён; наблюдаемые CLI/MCP коды и сообщения недопустимых payload совпали с базой (32/32 CLI, 14/14 MCP), изменение схемы меняет транспорт без правки второго списка. Остальные продуктовые гарантии 0.41.0 сохранены; тег v0.41.0 не переписывался. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.41.0...v0.41.1).

## [0.41.0](https://github.com/VanDalkvist/arc-loop/tree/v0.41.0)

- Ядро использует готовые механизмы Effect 4.2.1 вместо собственных аналогов на трёх границах: вход `vision review` описан одной Effect Schema для пяти исходов с прежними обязательными/запрещёнными полями, форматами и стабильными кодами отказа (ручной декодер удалён); `arc-loop.tools.json` и `arc-loop.research.json` разбираются через `Schema.fromJsonString` со строгими опциями и прежними defaults/absent, кодами ошибок и last-wins повторяющихся ключей; `artifact-store.put` управляет временным inode через `Effect.acquireUseRelease`/`Exit`/`Cause`, сохраняя синхронный Store, канонические bytes, no-replace, fsync, права и коды, различая первичную причину, вторичные отказы и публикацию по readback. Постоянные проверки остаются продуктовыми: без сравнительных реализаций и нового тестового генератора; `records.parse` с `DUPLICATE_KEY`, канонические записи и зависимости не менялись. Обновлена переносимая инструкция: применять готовое средство по умолчанию и проверять поведение продукта, а не превосходство библиотеки. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.40.1...v0.41.0).

## [0.40.1](https://github.com/VanDalkvist/arc-loop/tree/v0.40.1)

- Исправления после независимого возврата 0.40.0: `repeated-work-guide` теперь считает `productCommand: available` готовым средством (`use-ready` consistent, дубликат не показан), а отсутствие измеренной цены (`occurrences`, `manualSteps`) оставляет создание/изменение локального средства `undetermined` и обоснование неполным с явным предупреждением; добавлен регрессионный тест. Skill уточняет запись повторной операции, её цены и проверенных средств в плане/наблюдении, а также объявление моментов создаваемого локального средства. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.40.0...v0.40.1).

## [0.40.0](https://github.com/VanDalkvist/arc-loop/tree/v0.40.0)

- Обычная успешная арка развивает харнесс продукта, даже когда исходный способ не давал ошибки: агент замечает повторную ручную подготовку, оценивает цену, проверяет штатные средства и готовый аналог, для разового случая не строит лишнего. В разрешённом случае он создаёт или меняет локальное средство продукта в той же арке и применяет его, материал несёт принятое решение и исключение продукта, а не универсальный отчёт. Skill описывает этот путь без обязательной второй арки, отдельного журнала и подмены продуктовой приёмки успехом инструмента. В `@arc-loop/harness-improvement` 0.2.0 добавлен необязательный `repeated-work-guide` для моментов planning/tool-choice/assessment: цена повтора, проверенные штатные средства, готовая замена, продуктовая граница и обоснование. Ядро и роли инструментов не менялись; разбор двух проектов на одном ядре с разными правилами и равные входы сохранены в исследовании. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.39.2...v0.40.0).

## [0.39.2](https://github.com/VanDalkvist/arc-loop/tree/v0.39.2)

- Исправление по независимому возврату 0.38.0: `vision show --decision` теперь проверяет append-only целостность истории решений и на неконсистентной истории (переписанные через `vision record` `decisions`) явно отказывает `VISION_DECISION_HISTORY_MISMATCH`, как `vision compare` и `arc show`; на консистентной истории адреса, `canonical`/`introducedAfter` и MCP-ответы не изменились. Уточнено описание доступности `appliedLessons` (`arc show`/`memory show`; `arc assess` и `vision compare` его не повторяют). [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.39.1...v0.39.2).

## [0.39.1](https://github.com/VanDalkvist/arc-loop/tree/v0.39.1)

- Уточнения read-only `history` после слепого RAT: `history case` теперь показывает порядок публикации назначений и наблюдений (без вывода о handoff); при найденных integrity issues `history runs` явно предупреждает, что `counts` сырые и включают несогласованные Run, а `verified` — только структурно целые; сообщение о расхождении assignment указывает, что изменён именно assignment.json; availability помечена как свойство снимка, recipientResult — как записанная локальная оценка. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.39.0...v0.39.1).

## [0.39.0](https://github.com/VanDalkvist/arc-loop/tree/v0.39.0)

- Read-only группа `history`: `history vision` (дельта двух ISA с цепочкой review→assessment→Run→observation), `history runs` (выборка Run/проверок, пять исходов, отрицательные/неполные Run, планы, оценки, источники и явная целостность), `history compare` (Git-порядок публикации отдельно от неизвестного native handoff; различия контракта, среды и выборки без причинности/времени/качества) и `history case` (оценки, связанные ISC с недостающей пробой, отдельные слои доступности/договора/применения/результата/переноса). `--revision <commit>` читает неизменяемый Git-снимок без checkout; записи не меняются, измерения не вызываются. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.38.0...v0.39.0).

## [0.38.0](https://github.com/VanDalkvist/arc-loop/tree/v0.38.0)

- `vision show --isc` восстанавливает первую редакцию, изменения, вклады и исходные версии арок с явными неизвестными; `vision show --decision` и `decisionsSincePin` дают адреса решений. `arc show` раскрывает применённые `lessonRefs` как `appliedLessons` и читает проектный указатель исследований `arc-loop.research.json` (файлы, решения с подтверждением или явным пробелом, уроки) без записи в `arc.json`. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.37.4...v0.38.0).

## [0.37.4](https://github.com/VanDalkvist/arc-loop/tree/v0.37.4)

- Проверки установки теперь выполняют действующий version-independent latest-stable resolver на локальном Git-репозитории, проверяют движение тега, отсутствие стабильного релиза, динамический архив и текущие команды onboarding; исправлены проверки прежнего README после переноса инструкции. Продуктовая логика 0.37.3 не менялась. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.37.3...v0.37.4).

## [0.37.3](https://github.com/VanDalkvist/arc-loop/tree/v0.37.3)

- В обычном планировании и приёмке учитывать затронутые действующие условия ISA, включая несвязанные с новой аркой. Точечный `prepare --isc` раскрывает исходную пробу, прежнее подтверждение и его источник; поиск остаётся ориентиром, а не автоматическим решением. Нет нового обязательного цикла, проверки всей ISA или изменения полномочий. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.37.2...v0.37.3).

## [0.37.2](https://github.com/VanDalkvist/arc-loop/tree/v0.37.2)

- Явные стабильные коды отказов, а не распознавание текста сообщения; CLI/MCP сохраняют исходную причину. Повтор после dispatch по-прежнему не вызывает провайдера с неизвестным исходом. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.37.1...v0.37.2).

## [0.37.1](https://github.com/VanDalkvist/arc-loop/tree/v0.37.1)

- При нехватке возможностей сначала использовать установленное и официальные источники; обоснованный отказ от установки допустим, установка ради PASS — нет. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.37.0...v0.37.1).

## [0.37.0](https://github.com/VanDalkvist/arc-loop/tree/v0.37.0)

- Готовые API и навыки проверяются до написания аналога. Чистые проверки перед dispatch; отказ прежде вызова сохраняет NOT_STARTED, неизвестный эффект после dispatch не повторяется. Типизированные ошибки Effect сохраняют причину. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.36.4...v0.37.0).

## [0.36.4](https://github.com/VanDalkvist/arc-loop/tree/v0.36.4)

- Обычная уполномоченная приёмка включает подтверждение доказанных, связанных активных ISC через vision review. Явное ограничение сохраняется; reached не изменяет ISA автоматически. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.36.3...v0.36.4).

## [0.36.3](https://github.com/VanDalkvist/arc-loop/tree/v0.36.3)

- Уточнена подсказка о проверке вклада после приёмки арки. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.36.2...v0.36.3).

## [0.36.2](https://github.com/VanDalkvist/arc-loop/tree/v0.36.2)

- Исправлена классификация неизвестной точности и ложного сигнала у harness-change-guide; пакет 0.1.1. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.36.1...v0.36.2).

## [0.36.1](https://github.com/VanDalkvist/arc-loop/tree/v0.36.1)

- Исправлены граничные случаи guide/sensor улучшения харнесса, добавлен поведенческий пример. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.36.0...v0.36.1).

## [0.36.0](https://github.com/VanDalkvist/arc-loop/tree/v0.36.0)

- Моменты решений в декларациях средств; необязательный пакет harness-improvement выявляет причины потерь и различает повтор доставки, независимый случай и похожий симптом. Без второго цикла обучения. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.35.2...v0.36.0).

## [0.35.2](https://github.com/VanDalkvist/arc-loop/tree/v0.35.2)

- Контекстная подсказка к планированию открытой арки; строгая проверка аргумента readLessons. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.35.1...v0.35.2).

## [0.35.1](https://github.com/VanDalkvist/arc-loop/tree/v0.35.1)

- Исправлены адресные подсказки моментов, метаданные полного индекса и область readLessons. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.35.0...v0.35.1).

## [0.35.0](https://github.com/VanDalkvist/arc-loop/tree/v0.35.0)

- Полный компактный индекс уроков, моменты применения и отключаемый experience-guide без подмены решения агента. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.34.1...v0.35.0).

## [0.34.1](https://github.com/VanDalkvist/arc-loop/tree/v0.34.1)

- Закреплён выбранный договор измерения и точный адрес плана; подмена контракта и неоднозначное продолжение исключены. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.34.0...v0.34.1).

## [0.34.0](https://github.com/VanDalkvist/arc-loop/tree/v0.34.0)

- Контекстное обнаружение подходящего инструмента и подсказка для выбранного измерения. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.33.2...v0.34.0).

## [0.33.2](https://github.com/VanDalkvist/arc-loop/tree/v0.33.2)

- Договор измерения — самостоятельный модуль поставщика; проверка охвата назначенной ревизии обязательна. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.33.1...v0.33.2).

## [0.33.1](https://github.com/VanDalkvist/arc-loop/tree/v0.33.1)

- Уточнены выбор экспорта и проверка охвата назначения в договоре. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.33.0...v0.33.1).

## [0.33.0](https://github.com/VanDalkvist/arc-loop/tree/v0.33.0)

- Договоры измерения принадлежат поставщикам; arc verify отличает актуальный пересчёт от исторической сверки или недоступного договора. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.32.0...v0.33.0).

## [0.32.0](https://github.com/VanDalkvist/arc-loop/tree/v0.32.0)

- Приёмка требует совместной опоры в каждом поддерживающем прогоне: нельзя объединять частичные PASS разных попыток. Подключаемый outcome-review раскрывает факты, но не заменяет оценщика. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.31.0...v0.32.0).

## [0.31.0](https://github.com/VanDalkvist/arc-loop/tree/v0.31.0)

- Компактная ориентация возвращающегося агента в prepare и arc show, включая оценку, неучтённые факты и ожидаемые возвраты. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.30.0...v0.31.0).

## [0.30.0](https://github.com/VanDalkvist/arc-loop/tree/v0.30.0)

- Переоценка вклада арки в ISA и новые результаты unseen; вывод хранится отдельно от локальной оценки. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.29.0...v0.30.0).

## [0.29.0](https://github.com/VanDalkvist/arc-loop/tree/v0.29.0)

- **Несовместимые изменения CLI:** arc create, arc list, arc show и arc plan заменили open, overview, ledger, loop и turn. Вместо run — arc check или assign/observe, отдельные decide и assess. История сохраняется; незавершённое старое измерение восстанавливается исходной сборкой. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.28.0...v0.29.0).

## [0.28.0](https://github.com/VanDalkvist/arc-loop/tree/v0.28.0)

- Подсказка об осознанном продолжении или остановке после обычной оценки. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.27.2...v0.28.0).

## [0.27.2](https://github.com/VanDalkvist/arc-loop/tree/v0.27.2)

- Восстановление явных вопросов владельцу до прогона и неопубликованных резервов. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.27.1...v0.27.2).

## [0.27.1](https://github.com/VanDalkvist/arc-loop/tree/v0.27.1)

- Различение текущего каталога и регистрации инструментов в живой MCP-сессии. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.27.0...v0.27.1).

## [0.27.0](https://github.com/VanDalkvist/arc-loop/tree/v0.27.0)

- Восстановление работы по записанному намерению и проверенному основанию оценки. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.26.0...v0.27.0).

## [0.26.0](https://github.com/VanDalkvist/arc-loop/tree/v0.26.0)

- Единая типизированная операция наблюдения и раздельные решения. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.25.0...v0.26.0).

## [0.25.0](https://github.com/VanDalkvist/arc-loop/tree/v0.25.0)

- Контекстная подготовка только для чтения и доступность средств. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.24.3...v0.25.0).

## [0.24.3](https://github.com/VanDalkvist/arc-loop/tree/v0.24.3)

- Проверка допуска новых ISC и восстановление пустой зарезервированной редакции. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.24.2...v0.24.3).

## [0.24.2](https://github.com/VanDalkvist/arc-loop/tree/v0.24.2)

- Восстановлена проверенная совместимость измерения Effect 0.1.1. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.24.1...v0.24.2).

## [0.24.1](https://github.com/VanDalkvist/arc-loop/tree/v0.24.1)

- Исправлено разрешение глобально установленного архива без включения Effect. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.24.0...v0.24.1).

## [0.24.0](https://github.com/VanDalkvist/arc-loop/tree/v0.24.0)

- Адресное изменение Vision и сравнение критериев закреплённой редакции. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.23.0...v0.24.0).

## [0.23.0](https://github.com/VanDalkvist/arc-loop/tree/v0.23.0)

- Сохранение измерения по назначению и повторяемая доставка доказательства. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.22.1...v0.23.0).

## [0.22.1](https://github.com/VanDalkvist/arc-loop/tree/v0.22.1)

- Обязательный вход идентичности измерителя сохраняется при npm 11 и 12. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.22.0...v0.22.1).

## [0.22.0](https://github.com/VanDalkvist/arc-loop/tree/v0.22.0)

- Успех операции записи и сверки отделён от результата прогона. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.21.0...v0.22.0).

## [0.21.0](https://github.com/VanDalkvist/arc-loop/tree/v0.21.0)

- Вклад локального критерия привязан к точной редакции Vision. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.20.0...v0.21.0).

## [0.20.0](https://github.com/VanDalkvist/arc-loop/tree/v0.20.0)

- Каноническая неизменяемая версионируемая ISA. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.19.1...v0.20.0).

## [0.19.1](https://github.com/VanDalkvist/arc-loop/tree/v0.19.1)

- Наблюдение Git-выпуска закреплено за полученными координатами Git. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.19.0...v0.19.1).

## [0.19.0](https://github.com/VanDalkvist/arc-loop/tree/v0.19.0)

- Неподдерживаемые схемы входа выявляются в редакторе и авторском preflight. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.18.0...v0.19.0).

## [0.18.0](https://github.com/VanDalkvist/arc-loop/tree/v0.18.0)

- Необязательная официальная диагностика Effect без автоматического включения или установки checker. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.17.0...v0.18.0).

## [0.17.0](https://github.com/VanDalkvist/arc-loop/tree/v0.17.0)

- Решение на проверенной квитанции без повторного чтения фактов. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.16.0...v0.17.0).

## [0.16.0](https://github.com/VanDalkvist/arc-loop/tree/v0.16.0)

- Необязательные guide и inferential review черновика микро-ISA. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.15.0...v0.16.0).

## [0.15.0](https://github.com/VanDalkvist/arc-loop/tree/v0.15.0)

- Отдельные типизированные операции исполнителя и обнаруживаемая схема автора. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.14.0...v0.15.0).

## [0.14.0](https://github.com/VanDalkvist/arc-loop/tree/v0.14.0)

- Неизменяемое открытие арки с полным обещанием. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.13.1...v0.14.0).

## [0.13.1](https://github.com/VanDalkvist/arc-loop/tree/v0.13.1)

- Исправлена поставка версионируемого графа npm-провайдеров. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.13.0...v0.13.1).

## [0.13.0](https://github.com/VanDalkvist/arc-loop/tree/v0.13.0)

- Закреплённые ожидания и исходные наблюдения видны в ledger. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.12.0...v0.13.0).

## [0.12.0](https://github.com/VanDalkvist/arc-loop/tree/v0.12.0)

- Необязательные средства сверки релиза в штатной композиции. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.11.0...v0.12.0).

## [0.11.0](https://github.com/VanDalkvist/arc-loop/tree/v0.11.0)

- Effect для записей и исполняемых входов; удалён Ajv. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.10.0...v0.11.0).

## [0.10.0](https://github.com/VanDalkvist/arc-loop/tree/v0.10.0)

- Публичный чистый контракт инструмента, декларации и производная схема. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.9.0...v0.10.0).

## [0.9.0](https://github.com/VanDalkvist/arc-loop/tree/v0.9.0)

- Выбранные владельцем npm-инструменты доступны в установленном CLI и MCP. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.8.2...v0.9.0).

## [0.8.2](https://github.com/VanDalkvist/arc-loop/tree/v0.8.2)

- Исторические решения читаются без повторного применения текущей политики допуска. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.8.1...v0.8.2).

## [0.8.1](https://github.com/VanDalkvist/arc-loop/tree/v0.8.1)

- Отрицательные итоги прогона не завершают MCP-сервер. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.8.0...v0.8.1).

## [0.8.0](https://github.com/VanDalkvist/arc-loop/tree/v0.8.0)

- Обзор арок проекта и подтверждённого положения каждой. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.7.0...v0.8.0).

## [0.7.0](https://github.com/VanDalkvist/arc-loop/tree/v0.7.0)

- **Несовместимое изменение:** уроки стали JSON-записями рабочего проекта. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.6.0...v0.7.0).

## [0.6.0](https://github.com/VanDalkvist/arc-loop/tree/v0.6.0)

- **Несовместимое изменение:** единое имя arc-loop для CLI, skill и MCP. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.5.1...v0.6.0).

## [0.5.1](https://github.com/VanDalkvist/arc-loop/tree/v0.5.1)

- Единый исходный skill и установка CLI с выбором SemVer. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.5.0...v0.5.1).

## [0.5.0](https://github.com/VanDalkvist/arc-loop/tree/v0.5.0)

- CLI с обнаруживаемым интерфейсом и одним устанавливаемым skill. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.4.0...v0.5.0).

## [0.4.0](https://github.com/VanDalkvist/arc-loop/tree/v0.4.0)

- Код и тесты перемещены в src; разработка из корня проекта. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.3.0...v0.4.0).

## [0.3.0](https://github.com/VanDalkvist/arc-loop/tree/v0.3.0)

- Измеряющая версия Arc Loop закреплена независимо от измеряемого объекта. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.2.0...v0.3.0).

## [0.2.0](https://github.com/VanDalkvist/arc-loop/tree/v0.2.0)

- Документирована связь обратной связи и решений об ограничениях с записями исследования. [Изменения](https://github.com/VanDalkvist/arc-loop/compare/v0.1.0...v0.2.0).

## [0.1.0](https://github.com/VanDalkvist/arc-loop/tree/v0.1.0)

- Неизменяемые планы и назначения, сверка наблюдений и воспроизведение итога.

Ранние записи восстановлены по сообщениям коммитов существующих тегов; поздние — также по актуальным описаниям и истории сравнения. Полный текст прежнего README сохраняется в [снимке до разделения документации](https://github.com/VanDalkvist/arc-loop/blob/8a98cc6314b5459d47e6ca9bcf5415881f93c1f9/README.md).
