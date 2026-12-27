# 43 · Проверка исправлений 0.36.1

27.12.2026 · Кандидат `289ed12` (тег `v0.36.1`), архив `arc-loop-0.36.1.tgz` SHA-256 `46bb9958129cfa38ed7617d329878aba40ed427f5142765dcb0073b0d546f672`. [Независимая проверка 0.36.0](harness-improvement-review-0.36.0.md) · [поведенческая проба обычной арки](harness-improvement-behavior-demo.md).

## Исправления после находок

- **Guide (`src/tools/harness-improvement/entry.mjs`).** `fitLate` теперь возвращает `contradicted` при `protection.accuracy="false-warning"`; опция `move-moment` в этом случае `not-indicated`; `review` явно говорит: «The existing signal is a false warning: moving its moment does not fix its inaccuracy; narrow or disable it.». Blank `symptom/subject/evidence` отклоняются `INVALID_TOOL_INPUT`.
- **Sensor.** `arcEntries` берёт `evidence` и наблюдаемый текст из `observations[]` записанных прогонов и передаёт все `evidences` в сравнение; `compare` проверяет совпадение с любым из них. Поэтому тот же записанный возврат распознаётся как `repeat_delivery` по наблюдённому `evidence` без обязательного `address`. Blank обязательные поля `case` и `past[]` отклоняются `INVALID_TOOL_INPUT`.
- **Регрессии.** `harness.test.mjs`: +2 теста (7 всего). Установленная приёмка `harness-improvement.mjs` на 0.36.1 включает `false-warning + after-decision`, сравнение по `observations[].evidence` без `address` и отказ на пробельных значениях.

## Что прогнано на 0.36.1

- Чистое извлечение `git archive v0.36.1` → `npm ci` → `npm run build` → `npm pack`: архив побайтно равен `46bb99…` (совпал с архивом поведенческой пробы).
- `npm test`: 107/107 PASS.
- `scripts/acceptance/harness-improvement.mjs` на архиве: PASS по ISC-1…5 (механика, CLI/MCP, отключение/изоляция).
- [Поведенческая проба обычной арки](harness-improvement-behavior-demo.md): в одноразовом проекте с установленным 0.36.1 агент прошёл планирование → отклонение → Sensor (repeat/similar/new) → Guide (absence, create complete) → локальная проверка в той же арке (плохой пример exit 1, хороший exit 0, содержимое получателя отдельно chars=40) → контроль лишнего средства без изменения конфигурации → open/not_reached/reached оценки с причинами → 0 автоматических уроков. Первичные артефакты в `arc43-behavior-demo/`.

## Границы

- Поведенческую пробу выполнял автор коробочки; она показывает реальный путь арки с первичными записями, но не является независимым исполнителем и не доказывает перенос на другую работу.
- Повторная независимая проверка 0.36.1 запрашивается у отдельного DeepSeek Max агента до `arc assess`; её результат будет записан в `arc-000043/loop-000001/turn-000002/run-000002` и следующим коммитом.
