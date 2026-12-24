# arc-loop

Инструмент для агента, который ведёт проверяемую работу над изменением продукта. Пакет даёт одну команду `arc-loop`, [один авторский skill](src/skills/arc-loop/SKILL.md) и MCP-инструменты. [Зачем это нужно](https://github.com/VanDalkvist/arc-loop/tree/main/.arc-loop/vision/versions) (текущая версия: `arc-loop vision show`) · [Исследования](https://github.com/VanDalkvist/arc-loop/tree/main/docs/research).

Разрабатываете сам Arc Loop? [Найдите открытую арку по номеру: постановка, исследование и границы работы](docs/research/2026-12-24/README.md).

### Подключение

Нужны Node ≥22.18, совместимый npm и локальная POSIX-файловая система. Для разработки и проверки поставки используйте последние **стабильные** Node и npm, не alpha. В npm registry пакет не опубликован. npm 12 по умолчанию запрещает Git-зависимости. Вместо ослабления политики соберите один архив из проверенного тега. Проверьте происхождение тега и код сборки до `npm ci`: в исходниках выполняется `prepare`.

В отдельном временном каталоге, в одной POSIX-оболочке:

```sh
git clone --depth 1 --branch v0.29.0 https://github.com/VanDalkvist/arc-loop.git arc-loop-release
cd arc-loop-release
git rev-parse HEAD
```

После проверки ревизии:

```sh
npm ci
archive="$PWD/$(npm pack --silent)"
```

**Локально:** перейдите в корень своего npm-проекта в этой же оболочке. Сохраните архив по устойчивому адресу для последующих `npm ci` (для общей установки передавайте архив вместе с проектом):

```sh
mkdir -p vendor
cp -n "$archive" vendor/arc-loop-0.29.0.tgz
cmp "$archive" vendor/arc-loop-0.29.0.tgz && npm install --save-dev ./vendor/arc-loop-0.29.0.tgz
```

Только после успешной установки:

```sh
npm exec -- arc-loop skills add --no-global
npm exec -- arc-loop --llms
```

**Глобально вместо локальной установки:** в той же оболочке `npm install --global "$archive"`. Вызывайте просто `arc-loop`. Архив уже содержит CLI и `dist/dependency-input.json`. Идентичность инструмента охватывает его собственные байты и заявленные входы сборки, не полное дерево установленной среды.

Сама установка не меняет профили агентов. Для stdio MCP клиенту нужен исполняемый `node_modules/.bin/arc-loop` проекта, аргумент `--mcp` и нужный рабочий каталог. Параметры операций даёт `tools/list` или `arc-loop <команда> --schema --json`.

Из корня проекта вызовите `npm exec -- arc-loop` без ID. Для поиска по обещанию, критериям и вопросам и чтения конкретной арки:

```sh
npm exec -- arc-loop arc list --query report --json
npm exec -- arc-loop arc show arc-000001 --json
```

Вместо `report` подставьте фрагмент текста, вместо `arc-000001` — адрес из списка. В пустом проекте сначала создайте арку. Поиск буквальный: команда показывает все совпадения и не выбирает работу за вас. `arc show` возвращает и новые факты, и именно те наблюдения, на которых основана оценка.

### Работа с аркой · несовместимые изменения 0.29.0

`arc create` вместо `open` фиксирует обещание и локальные критерии вместе. `arc list` и `arc show` заменили `overview` и `ledger`. Вместо отдельных `loop` и `turn` используйте `arc plan`. Пример в пустом проекте:

```sh
npm exec -- arc-loop arc create --ideal 'Recipient can read the report' --criteria '[{"id":"ISC-1","criterion":"Recipient opens the report"}]'
npm exec -- arc-loop arc plan arc-000001 --question 'Can the recipient read it?' --prediction '{"goal":"Readable report","observation":"Request accepted","hypothesis":"Report available","alternative":"Request only queued","intervention":"Open as recipient","falsifier":"Access denied","checks":["Recipient opens the report"]}'
```

Повторите вопрос с другой гипотезой для нового витка. Другой вопрос создаёт отдельную линию проверки, другое обещание — отдельную арку. Для явного вклада в ISA прочитайте `vision show` и добавьте при создании `--vision '{"version":"vision-000001","contributions":[{"arcCriterionId":"ISC-1","visionCriterionId":"ISC-2"}]}'` со своими значениями. Программа проверит актуальность версии и закрепит хеш. Это не зачёт глобального критерия.

Вместо ручной цепочки `run` используйте `arc check <arc> --target <file>` для поддержанной локальной проверки или `arc assign <arc> --target <subject> --revision <revision>` и `arc observe <arc> --address <address> --facts <JSON>` для внешней. При нескольких планах уточните `--question` и `--hypothesis`. Для нового замера той же ревизии задайте отличимое имя `--sample`. При сбое сначала прочитайте `arc show`: `arc check <arc> --address <address>` доставит сохранённый ответ, но не повторит вызов с неизвестным исходом. `arc verify` только читает квитанцию: `VERIFIED` означает пересчёт, `HISTORICAL` — сверку связей без пересмотра старого результата. Успешная операция возвращает exit 0 при любом `result.status` (`SATISFIED`, `FAILED`, `INCOMPLETE`); отказ операции — exit 2 или ошибка MCP.

`arc decide` фиксирует отдельный выбор и причину. Для оценки целого `arc assess` не требует такого шага: укажите `--judgement` с `verdict`, `summary` и `evidence` — списком оснований с `criterionId`, при необходимости `checkId` и уточнением предмета, ревизии или адреса. Для `reached` нужны явные ссылки на PASS по каждому локальному критерию и по каждой проверке поддерживающего плана на том же предмете и ревизии. Независимые вопросы разделяйте при планировании. Соответствие фактов смыслу обещания проверяет оценщик. Открытый вопрос владельцу (`ownerDecision` с `question` и `reason`) допускает пустой список, но не даёт разрешения. Полные схемы: `arc-loop arc <действие> --schema --json`. Имена MCP начинаются с `arc_`, структурированные аргументы передавайте без JSON-кодирования. Старые команды удалены, сохранённые записи не требуют миграции. Для возврата в незавершённое назначение прежнего инструмента используйте исходную сборку; новый замер фиксируйте отдельно.

Владелец меняет ISA одной операцией `arc-loop vision change --payload <JSON>` (в MCP — `vision_change`). Её схема доступна через `vision change --schema --json`: укажите точный `base` (version, sha256 из `vision show`), причину и действие `revise/add/confirm/archive/replace/revoke`. Замена сохраняет старый критерий в архиве и создаёт новый без зачёта; отзыв зачёта оставляет условие активным. Для критерия рубежа требуется одновременно уточнить рубеж. Точный повтор возвращает прежнюю редакцию; конфликт не перезаписывает её. `vision compare <arc>` показывает исходные и текущие условия по закреплённым связям. Самостоятельная постановка арки и её исторический итог не меняются.

Память принадлежит рабочему проекту: `arc-loop memory list` читает действующие уроки до открытия арки. При переходе с 0.6 это заменяет список по ID арки; прежние записи остаются в их исходной ревизии. Один урок можно использовать в нескольких арках.

Собственные guide, sensor и gate можно поставлять обычным npm/Git-пакетом. Владелец устанавливает доверенный пакет в свой проект и выбирает доступные действия через `arc-loop tools --help`. Агент видит назначение активных средств через `arc-loop tools call --help` или MCP `tools/list`, выбирает действие по своему вопросу и получает его собственную схему входа. [Проверка tools.json до подключения](src/modules/tool-sdk/README.md). Авторы публикуют короткий `tools.json` с [версионным адресом `$schema`](https://raw.githubusercontent.com/VanDalkvist/arc-loop/v0.19.0/src/modules/tool-sdk/manifest.schema.json). Публичный импорт `arc-loop/tool-sdk` и схема `arc-loop/tool-sdk/manifest.schema.json`. [Переносимый пакет с тремя инструментами](https://github.com/VanDalkvist/arc-loop/tree/v0.19.0/src/modules/project-tools/fixtures/rule-reference).

С обычной установкой доступна отключаемая [проверка Git-выпуска](src/tools/release-evidence/README.md): гайд помогает выбрать bump или «не релиз», сенсор читает публичный GitHub, гейт проверяет только заявление о конкретном теге. Владелец видит состояния подключений через `arc-loop tools list`. Обнаружение ничего не запускает; `arc-loop tools remove @arc-loop/release-evidence` убирает пакет из проекта до явного повторного подключения. Установленные проекты с собственным списком его сохраняют.

В чистом проекте также доступны отключаемые [инструменты качества микро-ISA](src/tools/isa-quality/README.md). До фиксации арки агент выбирает guide по описанию, составляет критерии и передаёт черновик inferential sensor для предметных вопросов и явных структурных сигналов. Суждение о достаточности остаётся у агента.

[Диагностика Effect](src/tools/effect-quality/README.md) поставляется **выключенной**. В TypeScript-проекте владелец выбирает `arc-loop tools add @arc-loop/effect-quality`. Сенсор читает один файл с уже установленным официальным `@effect/language-service` и отличает «сообщений нет» от «файл не проверен». В других проектах он не появляется сам.

**Разработка самого инструмента:** `npm ci`, `npm run check`, `npm test`. Пакет для локальной установки создаёт `npm pack`. Рабочие материалы самого Arc Loop находятся в `.arc-loop/`, продукт — в `src/`.

[MIT](LICENSE)
