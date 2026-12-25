# Кто выбирает проверку и где должна появиться помощь

Срез: [main 30414e6, 0.33.2](https://github.com/VanDalkvist/arc-loop/tree/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac). Дополнение к разбору [реального пути 39](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/docs/research/2026-12-25/sensor-choice-in-the-agent-lifecycle.md).

**Уже запланировано в арке 40.** Проект отдельно развивает выбор подходящего действия агентом, своевременную подсказку к этому выбору и детерминированное исполнение уже выбранного измерения. Их нельзя засчитать одним успешным запуском сенсора.

## Как это задумывали

В [первом исследовании 17 и 22](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/docs/research/2026-12-24/prepare-and-tools.md#L5-L18) (объединены в 31) роли разведены: владелец определяет допустимый состав, автор описывает применение, исполнитель задаёт намерение и выбирает по смыслу, код гарантирует явные связи и полноту доступной выборки. В [проекте пробы 22](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/docs/research/2026-12-24/tool-selection.md#L7-L23) хотели проверить первый выбор без подсказанного имени: ошибку выбора, лишний вызов и ошибочный смысл вывода. Сначала попробовать существующий `purpose`, затем, если этого недостаточно, изменить момент выдачи. Не вводить обязательную стадию или скрытый вызов.

Позднее [исследование CTA](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/docs/research/2026-12-24/after-028/steering.md#L5-L18) прямо разложило помощь по моментам: при выборе гипотезы показать подходящие средства; при назначении с точным договором предложить адрес измерения с готовыми аргументами, а для уже полученного факта — путь доставки; при отклонении показать неизвестность; перед оценкой помочь сопоставить обещание и основание. Это проект пробы, а не наблюдавшееся поведение.

## Что увидит исполнитель сейчас

```text
Вопрос / что изменит решение?
     ↓
prepare или arc show + карточки tools call
     ↓
ИСПОЛНИТЕЛЬ выбирает нужный факт и способ его получить
     ├─ один файл, один check, один точный measurement-criterion
     │     → arc check → назначение + замер + Observation/Result
     └─ обычный тест, неподдержанный замер или смысловое суждение
           → при внешнем возврате: arc assign → проверка → arc observe
           → либо обычная диагностика, если запись Run не нужна
     ↓
Оценщик связывает полученный факт с обещанием арки
```

Источник знания о развилке — [установленный skill: выбрать наблюдение, прочитать доступные действия](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/src/skills/arc-loop/SKILL.md#L14-L18) и его [Local measurement / Cold preparation / External work / Challenge the outcome](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/src/skills/arc-loop/SKILL.md#L28-L36). На холодном входе `prepare` показывает карточки `purpose`, role, execution, при наличии measurement и ссылку на схему; `tools call --help` и индивидуальная `--schema` либо MCP tools/list показывают описание и вход. Поиск `prepare --query` буквальный, не семантический, не привязан автоматически к текущему Loop. [Код подготовки](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/src/modules/prepare/index.ts#L86-L112) прямо возвращает «Agent chooses or rejects a candidate by its purpose and current work».

**Почему может не понадобиться сенсор.** Например, если план требует проверить доставленную сумму и валюту, нужно читать факт получателя; если нужно проверить весь npm-архив — запустить соответствующий тест или сценарий. Произвольный обычный тест нельзя передать в `arc check`: у него нет флагов `--command`, `--sensor` или выбора одного check из многопроверочного Turn. [Справка и параметры](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/src/modules/cli/arc.ts#L127-L171) · [Выбор плана и фиксация назначения](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/src/modules/arc-actions/index.ts#L63-L104) · [строгое сопоставление активного measurement по строке](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/src/modules/evidence-delivery/index.ts#L103-L128). В `arc assign / arc observe` сохраняется нужное свидетельство; для заранее передаваемой работы назначение предшествует исполнению. `tools call` сам ничего не пишет в Run, а прочие промежуточные диагностические команды не обязаны становиться Run. Не надо повторять уже пригодный замер для оформления истории.

Сейчас техническое продолжение **существующего** незавершённого Run есть в [pendingReturns.continueWith](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/src/modules/arc-outcome/index.ts#L256-L273): локальный адрес ведёт на `arc check --address`, внешний — на `arc observe --address`. После `arc assess` собственно [CTA](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/src/modules/cli/arc.ts#L195-L246) предлагает `arc show`, `arc list` и `vision compare` по вердикту и связанной ISA. На `arc plan` такой контекстной подсказки к выбору способа ещё нет. Список доступных инструментов не оценивает достаточность измерения и не решает, нужно ли назначать Run для произвольной проверки.

## Какие арки отвечают за переход

| Арка / статус на этом срезе | Что обещали и что установлено |
|---|---|
| [31 · Contextual Guidance, reached](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/.arc-loop/arcs/arc-000031/arc.json#L3-L39) | ISC-3/4: самостоятельный выбор среди близких кандидатов. [Независимый холодный агент на 0.25.0](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/.arc-loop/arcs/arc-000031/loops/loop-000001/turns/turn-000001/runs/run-000002/observations.json#L16-L26) выбрал ISA guide и Effect sensor из карточек и вызвал напрямую. Это наблюдение выбора, но оно предшествует новому `arc check`. |
| [37 · Executor/Successor, reached](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/.arc-loop/arcs/arc-000037/arc.json#L9-L22) | ISC-2/3: перед вмешательством план, затем уже выбранное локальное измерение без ручных реквизитов. [Факты 11–12](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/.arc-loop/arcs/arc-000037/loops/loop-000001/turns/turn-000001/runs/run-000002/observations.json#L65-L76) проверяют действительную диагностику и автоматическую связь записей, не самостоятельный выбор инструмента без знания маршрута. |
| [39 · Measurement contract, reached](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/.arc-loop/arcs/arc-000039/arc.json#L3-L19) | ISC-1/2: интерпретация у поставщика, общий `arc check` для двух договоров. [Сценарий проверки](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/scripts/acceptance/measurement-contracts.mjs#L86-L111) знает критерии заранее. Испытана техническая маршрутизация, не смысловой выбор незнакомого агента. |
| [38 · Returning agent, reached](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/.arc-loop/arcs/arc-000038/arc.json#L3-L19) | ISC-2/4: восстановление существующей работы и уже известных адресов; это помогает не запустить снова отработавшую проверку. |
| [40 · Исполнитель в момент решения, обещание](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/.arc-loop/arcs/arc-000040/arc.json#L3-L39) | ISC-1 → проектный ISC-23: уместные инструменты при смене темы. ISC-2 → ISC-52: полезное ближайшее действие с известными адресами от планирования до оценки. ISC-3: подсказка не действует сама и не обходит отзыв. ISC-4: новый guide найден по декларации, не по хардкоду. У 40 на этом срезе только `arc.json`, нет Loop/Plan/Run/Assessment. |
| [46 · Переоценка, open](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/.arc-loop/arcs/arc-000046/arc.json#L9-L21) | ISC-3 прямо требует отличать доказанный технический путь 37 от недоказанного выбора холодного исполнителя; ISC-4 требует получить недостающий факт, а не повторять пригодное измерение. |

В [проектном ISC-23](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/.arc-loop/vision/versions/vision-000009/vision.json#L248-L255) формально задан контраст черновик/ожидающая проверки ревизия с изменением доступности; в [ISC-52](https://github.com/VanDalkvist/arc-loop/blob/30414e6b9e878a2ead6ee9d4c39b3079d08ab8ac/.arc-loop/vision/versions/vision-000009/vision.json#L555-L563) — смена замысла на приёмку и возможность завершить без навязанного продолжения. Оба на этом срезе не подтверждены. Арка 41 посвящена своевременному подбору **уроков**, а не маршрутизации сенсоров; 42 — достаточности фактов, 43 — устранению повторяющейся потери сигнала. Они не заменяют 40.

**Недостающая проверка.** У 40 уже есть место для проверки выбора между штатным measurement и обычной проверкой (ISC-1/2). Но отдельного зафиксированного плана, в котором новый исполнитель сам выбирает один из этих путей в 0.33.2, пока не найдено. Ранняя исследовательская проба сознательно предлагала проверить выбор до раскрытия правильного ответа. Так можно различить обнаружимость, понимание и техническую доставку, не вводя нового назначения арки или критерия ISA. Пример для возможного контроля в 40, не новое обязательство: пара похожих задач, одна допускает точный однофайловый measurement, другая требует обычного составного теста. Проверить объяснение выбора и фактическую команду, не подсказывая её. Если полезное свидетельство уже существует, не запускать повтор для прохождения CTA.

Проверка выполнена по текущему коду, полным описаниям и историям арок. Новый агентский прогон не проводился. Ничего в планах или ISA не изменено.
