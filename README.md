# Arc Loop

[Видение](VISION.md) · [Контракт прогона v1](docs/loops/README.md) · [JSON Schema](schemas/v1/) · [Пример результата](examples/loops/loop-000099/runs/run-000001/result.json)

**0.1.0 · Активная разработка.** Первая работающая возможность — запись и воспроизводимая проверка результатов. До запуска заказчик фиксирует критерии. Исполнитель возвращает наблюдение по каждому ID. Только код вычисляет итог. Одинаковые входы дают одинаковые файлы независимо от порядка ключей и проверок.

## Воспроизвести пример

Node.js ≥ 22.18, команды из корня репозитория. Синтетический ответ HTTP 202 есть, проверку выдачи результата не запускали.

```sh
npm ci --ignore-scripts
npm test
sample=examples/loops/loop-000099
npm run --silent arc -- plan < "$sample/plan.json"
npm run --silent arc -- start loop-000099 run-000001 synthetic-delivery fixture-v1
npm run --silent arc -- finish loop-000099 run-000001 < "$sample/runs/run-000001/observations.json"
npm run --silent arc -- verify loop-000099 run-000001
```

У двух последних команд ожидается код `1` и `INCOMPLETE`: не проверен `check-0002`. Это записанный неполный результат, не ошибка формата. Без настоящего наблюдения о выдаче нельзя заявлять, что работа доставлена. Пример не запускает сервис и не доказывает гипотезы ниже.

## Планы исследований

- `loop-000001` · [Диагностика без приёмки](docs/loops/loop-000001/README.md) · [plan.json](docs/loops/loop-000001/plan.json)
- `loop-000002` · [Ранняя обратная связь](docs/loops/loop-000002/README.md) · [plan.json](docs/loops/loop-000002/plan.json)

Диагностика, содержательное ревью и независимая приёмка не автоматизированы. CLI не запускает агентов и не заменяет команды [архивного Arch Loop](https://github.com/VanDalkvist/arch-loop/tree/4f3ea14d4a6f18215de2c5c7d60518dfa6958d93). Оттуда взяты [видение](https://github.com/VanDalkvist/arch-loop/blob/4f3ea14d4a6f18215de2c5c7d60518dfa6958d93/VISION.md) и вопрос об обратной связи.

[MIT](LICENSE)
