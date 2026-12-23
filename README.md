# arc-loop

Инструмент для агента, который ведёт проверяемую работу над изменением продукта. Пакет даёт одну команду `arc-loop`, [один авторский skill](src/skills/arc-loop/SKILL.md) и MCP-инструменты. [Зачем это нужно](https://github.com/VanDalkvist/arc-loop/blob/main/VISION.md) · [Исследования](https://github.com/VanDalkvist/arc-loop/tree/main/docs/research).

### Подключение

Нужны Node ≥22.18, npm и локальная POSIX-файловая система. Из каталога **своего npm-проекта** установите совместимый выпуск с GitHub и подключите навык только в этом проекте:

```sh
npm install --save-dev 'git+https://github.com/VanDalkvist/arc-loop.git#semver:^0.7.0'
npm exec -- arc-loop skills add --no-global
npm exec -- arc-loop --llms
```

npm выбирает Git-тег в диапазоне от 0.7.0 до 0.8.0 (не включая 0.8.0); lock-файл проекта сохраняет конкретную ревизию. Установка пакета сама по себе не меняет профили агентов. Для stdio MCP клиенту нужен исполняемый `node_modules/.bin/arc-loop` этого проекта, аргумент `--mcp` и нужный рабочий каталог. Параметры операций даёт `tools/list` или `arc-loop <команда> --schema --json`.

Для проекта без npm-зависимости можно поставить готовый архив глобально: `npm install --global ./arc-loop-0.7.0.tgz`. Архив также получается напрямую с GitHub: `npm pack 'git+https://github.com/VanDalkvist/arc-loop.git#semver:0.7.0'`. После глобальной установки вызывайте просто `arc-loop`. В npm registry пакет не опубликован.

Память принадлежит рабочему проекту: `arc-loop memory list` читает действующие уроки до открытия арки. При переходе с 0.6 это заменяет список по ID арки; прежние записи остаются в их исходной ревизии. Один урок можно использовать в нескольких арках.

**Разработка самого инструмента:** `npm ci`, `npm run check`, `npm test`. Пакет для локальной установки создаёт `npm pack`. Рабочие материалы самого Arc Loop находятся в `.arc-loop/`, продукт — в `src/`.

[MIT](LICENSE)
