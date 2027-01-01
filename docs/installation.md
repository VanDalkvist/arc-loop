# Установка Arc Loop

Нужны Node ≥22.18, совместимый npm и локальная POSIX-файловая система. Для разработки и проверки поставки используйте последние **стабильные** Node и npm, не alpha. В npm registry пакет не опубликован. npm 12 по умолчанию запрещает Git-зависимости. Вместо ослабления политики соберите один архив из проверенного тега. Проверьте происхождение тега и код сборки до `npm ci`: в исходниках выполняется `prepare`.

При установке выбирается самый новый стабильный Git-тег вида `vMAJOR.MINOR.PATCH`, без prerelease и build metadata. Значение package.json в main не считается релизом. Список выпущенных версий — в [CHANGELOG](../CHANGELOG.md).

В отдельном временном каталоге, в одной POSIX-оболочке:

```sh
set -e
remote=https://github.com/VanDalkvist/arc-loop.git
refs=$(git ls-remote --tags --refs --sort=-version:refname "$remote")
selected=$(printf '%s\n' "$refs" | awk '$2 ~ /^refs\/tags\/v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/ { print $1, $2; exit }')
test -n "$selected" || { echo "No stable Arc Loop tag found" >&2; exit 1; }
object=${selected%% *}
tag=${selected#*refs/tags/}

git clone --depth 1 --branch "$tag" "$remote" arc-loop-release
cd arc-loop-release
test "$(git rev-parse "refs/tags/$tag")" = "$object"
test "$(git rev-parse HEAD)" = "$(git rev-parse "refs/tags/$tag^{commit}")"
printf 'Tag: %s\n' "$tag"
git rev-parse HEAD
```

Тег выбран один раз; после клонирования проверяются тот же объект тега и соответствующий ему HEAD. После проверки происхождения и кода сборки:

```sh
npm ci
filename=$(npm pack --silent)
archive="$PWD/$filename"
test -f "$archive"
```

**Локально:** перейдите в корень своего npm-проекта в этой же оболочке. Сохраните архив по устойчивому адресу для последующих `npm ci` (для общей установки передавайте архив вместе с проектом):

```sh
mkdir -p vendor
cp -n "$archive" "vendor/$filename"
cmp "$archive" "vendor/$filename"
npm install --save-dev "./vendor/$filename"
```

Только после успешной установки:

```sh
npm exec -- arc-loop skills add --no-global
npm exec -- arc-loop --llms
```

**Глобально вместо локальной установки:** в той же оболочке `npm install --global "$archive"`. Вызывайте просто `arc-loop`. Архив уже содержит CLI и `dist/dependency-input.json`. Идентичность инструмента охватывает его собственные байты и заявленные входы сборки, не полное дерево установленной среды.

Сама установка не меняет профили агентов. Для stdio MCP клиенту нужен исполняемый `node_modules/.bin/arc-loop` проекта, аргумент `--mcp` и нужный рабочий каталог. Параметры операций даёт `tools/list` или `arc-loop <команда> --schema --json`.

## Первый запуск

В корне рабочего проекта используйте `arc-loop prepare` (или `npm exec -- arc-loop prepare` при локальной установке). Команда возвращает текущую ISA, открытые работы, уроки и доступность средств. Она ничего не записывает и не запускает обработчики. Все шесть поставляемых bundled-пакетов активны по умолчанию в проекте без `arc-loop.tools.json`; существующий файл проекта остаётся авторитетным, а `prepare --moment`/`--all-tools` различают `active`, `not_connected`, `unavailable`, `disabled_by_owner` и `archived_by_owner`. Доверенный bundled-инструмент, который лишь не подключён или устарел после обновления, исполняющий агент может подключить или обновить сам: `arc-loop tools connect <package> [--tool <id>]` (MCP `tools_connect`) пишет только `arc-loop.tools.json`, сохраняет настройки, не импортирует/не вызывает код и не обходит `disable`/`archive` владельца; локальные и сторонние пакеты по-прежнему подключает владелец через `tools add`. Если ISA ещё не записана, `vision` покажет `absent`, а `arc create` откажет `NO_VISION`: первый снимок ISA записывает уполномоченный владелец или делегированный участник через `vision record` (Arc Loop не создаёт ISA автоматически). Для уже открытой арки без записанной связи с ISA используйте `arc continue` — новая append-only запись сохраняет `arc.json` и прежнюю историю. [Пример работы](../README.md#пример-одной-арки) · [Skill](../src/skills/arc-loop/SKILL.md).
