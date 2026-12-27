# 43 · Проверка коробочки улучшения харнесса на 0.36.0

27.12.2026 · Кандидат `dfc2e7a` (тег `v0.36.0`), архив `arc-loop-0.36.0.tgz` SHA-256 `4a0cb924b7073e108f5cf3f7593ebb839207ccca444b0ab86ca8c638ac4dbb27`. Это авторская проба установленного архива и подготовка к независимой проверке, не `reached` и не подтверждение Vision. [План и обещание](../../../.arc-loop/arcs/arc-000043/arc.json) · [замысел коробочки](harness-improvement-toolkit.md).

## Что прогнано

- `npm test`: 105/105 на исходниках (добавлены unit-тесты Guide/Sensor, моменты дескриптора, `prepare --moment`, CLI/MCP journey с `arc assess`).
- `npm run build` и `npm pack`: архив 0.36.0 содержит `dist/modules/tool-sdk/manifest.schema.json` с `moments` и встроенный `@arc-loop/harness-improvement`.
- `node scripts/acceptance/harness-improvement.mjs "$pack/arc-loop-0.36.0.tgz"`: установлен в два одноразовых проекта, проверены CLI и stdio MCP. Скрипт печатает `report.json`; локальный временный путь не публикуется.

## Факты по условиям

| Условие | Что наблюдалось на установленном 0.36.0 |
|---|---|
| ISC-1 | Пакет opt-in: до `tools add` его действий нет в `prepare --all-tools` и `prepare --moment`; после подключения `prepare --moment planning/deviation/assessment` перечисляет оба действия с `input.mcp.status=registered`, `handover` — `no_match`. CTA `arc create`/`arc show` открытой арки → `planning`; `FAILED` → `deviation`, в том числе после прежнего `SATISFIED`-витка; `SATISFIED` → `assessment`; `arc assess` (open/not_reached/reached) → `prepare --moment assessment`; `arc show` reached по-прежнему не предлагает planning. Отдельного запуска обучения и второго статуса нет. При `tools disable` действия исчезают, старый MCP leaf отвечает `TOOL_NOT_ACTIVE`, история и арка читаются; `enable` возвращает 2 соединения без дублей; второй проект ничего не видит. |
| ISC-2 | `harness-repetition-sensor` на одном запуске установленного CLI и MCP: первый виток (`rev-1`, тот же `address`/`evidence`) — `repeat_delivery`; `rev-2`/`rev-3` — `new_independent_case`; входящий `prior-invoice` с той же формулировкой симптома и другим предметом — `similar_symptom`. Без прошлого опыта `compared.total=0` и явная неизвестность повтора. В `unknowns` всегда остаются неизвестная причина и отсутствие доказанного ограничения всей системы; `boundary` запрещает вывод о причине/частоте/системном ограничении. Ни одного файла не записано. |
| ISC-3 | `harness-change-guide` на четырёх входах: `absence` → consistent только отсутствие; `late-delivery` → `move-moment` consistent; `unclear` → `change` consistent; `false-warning` → `disable` consistent. Полное обоснование (владелец, место, полномочия, условие пересмотра) даёт `complete=true`; без полномочий и условия пересмотра перечислены пропущенные поля. `localTestBoundary` говорит, что локальный тест не обязан становиться пакетом; `boundary` — что Guide не решает, не пишет и не меняет состав. |
| ISC-4 | В одноразовом проекте разрешённый локальный пробел: Guide при отсутствии защиты предлагает `create`. Локальная проверка `product/check-report.mjs` отклоняет пустой отчёт (exit 1) и принимает полный (exit 0); содержимое у получателя проверено отдельно (пустой текст против `Weekly report:`). Состав инструментов и `.arc-loop` не изменились, пакет не создавался. В случае лишнего средства (сигнал уже есть, доставлен до решения, ясен и точен) Guide показывает `signalWorked=true`, `leave-alone` consistent и предупреждает о дубликате/повторе; конфигурация и история не изменились. |
| ISC-5 | `arc assess` для open говорит о продолжении того же вопроса, для not_reached — остановиться или продолжать ту же обещанную работу при основании, для reached — остановиться или сравнить существующие обещания перед отдельным исходом; везде (кроме `ownerDecision`) есть `prepare --moment assessment`. После локального исправления и `reached` в памяти 0 уроков: исправление защиты не записало урок и не объявило перенос. |

## Направления Guide на контрольных входах

| Вход | absence | late-delivery | unclear | false-warning | Ведущий вариант |
|---|---|---|---|---|---|
| absence | consistent | contradicted | contradicted | contradicted | create (consistent) |
| late-delivery | contradicted | consistent | contradicted | contradicted | move-moment (consistent) |
| unclear | contradicted | contradicted | consistent | contradicted | change (consistent) |
| false-warning | contradicted | contradicted | contradicted | consistent | disable (consistent) |

## Пределы этой пробы

- Это авторская проба, а не независимое ревью и не холодный исполнитель; поведение выше проверено на подготовленных входах и в одноразовом проекте, где сценарий задаёт скрипт. Независимая проверка не-автором (DeepSeek Max отдельно) запрашивается до `arc assess`; её факты и возможные возражения записываются отдельно.
- Локальная демонстрация ISC-4/ISC-5 показывает механику и первичные выходы, но не доказывает перенос на следующую чужую работу (ISC-5 урока) и не подтверждает глобальные критерии ISA.
- Частота повторных поправок и сравнение с работой без Arc Loop не измерялись.
