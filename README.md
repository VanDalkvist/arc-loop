# Arc Loop

Инструмент для агента, который ведёт проверяемую работу над изменением продукта. Пакет даёт одну команду `arc`, [один авторский skill](SKILL.md) и MCP-инструменты. [Зачем это нужно](https://github.com/VanDalkvist/arc-loop/blob/main/VISION.md) · [Исследования](https://github.com/VanDalkvist/arc-loop/tree/main/docs/research).

### Подключение

Нужны Node ≥22.18, npm и локальная POSIX-файловая система. Из каталога **своего npm-проекта** можно установить проверенный выпуск напрямую с GitHub (запишет devDependency) и подключить навык только в этом проекте:

```sh
npm install --save-dev git+https://github.com/VanDalkvist/arc-loop.git#dca40ba09dc212d1499521d9bbccaffd4605fd2b
npm exec -- arc skills add --no-global
npm exec -- arc --llms
```

Установка пакета сама по себе не меняет профили агентов. Для stdio MCP клиенту нужен исполняемый `node_modules/.bin/arc` этого проекта, аргумент `--mcp` и нужный рабочий каталог. Параметры операций даёт `tools/list` или `arc <команда> --schema --json`.

Для проекта без npm-зависимости можно поставить готовый архив глобально: `npm install --global ./arc-loop-0.5.0.tgz`. Архив также получается напрямую с GitHub: `npm pack git+https://github.com/VanDalkvist/arc-loop.git#dca40ba09dc212d1499521d9bbccaffd4605fd2b`. После глобальной установки вызывайте просто `arc`. В npm registry пакет не опубликован.

**Разработка самого инструмента:** `npm ci`, `npm run check`, `npm test`. Пакет для локальной установки создаёт `npm pack`. Рабочие материалы самого Arc Loop находятся в `.arc-loop/`, продукт — в `src/`.

[MIT](LICENSE)
