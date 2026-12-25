# Откуда взялось буквальное соответствие критерия сенсору

Дополнение к [сравнительному ревью 39](arc-39-run-comparison-and-assignment-fit.md). Проверен Git до 0.33.2 (`781c9a9`). 

**Итог:** буквальное равенство появилось в арке 20 как узкий безопасный мост к одному средству; 37 перенесла этот мост в смысловую команду arc check; 39 обобщила принадлежность договора и добавила второго поставщика, но выбор по буквальному тексту сохранила. Тесты дали ровные результаты в том числе потому, что проверяли заранее выбранные и одинаковые строки, а не произвольное выражение намерения агентом.

## Хронология

| Где | Что обещали и что появилось |
|---|---|
| До 20 · 0.22.0 | В непосредственном предшественнике `ceaa1b7` [tool journey](https://github.com/VanDalkvist/arc-loop/blob/ceaa1b786109b1cd60c1850ac64169523c56b6b5/src/modules/cli/tool-observation-journey.test.ts#L32-L64) агент выбирал сенсор, отдельно вызывал tools call и сам записывал его ответ; вызов сенсора не становился результатом Run автоматически. |
| **20 · 0.23.0** · [c3a82ff3, 24 декабря 19:02 МСК](https://github.com/VanDalkvist/arc-loop/commit/c3a82ff3063b98feddc6ba75f68e63ea4c391682) | [План c13c07f1](https://github.com/VanDalkvist/arc-loop/commit/c13c07f12b897aac8621aaecc0038cbc1c24093a) и [обещание](../../../.arc-loop/arcs/arc-000020/arc.json) требовали надёжного назначения и заранее известного соответствия одному вычислимому средству, чтобы исключить ложный PASS и повторный эффект. Первое найденное исполняемое сравнение в этом маршруте появилось в новом [evidence-delivery/index.ts, строки 9–18](https://github.com/VanDalkvist/arc-loop/blob/c3a82ff3063b98feddc6ba75f68e63ea4c391682/src/modules/evidence-delivery/index.ts#L9-L18): жёсткая английская строка и отказ при несовпадении. Отдельно проверялись exact package/tool/version. Skill прямо предписывал именно эту строку. |
| **37 · 0.29.0** · [3e5c54fa, 25 декабря 02:16 МСК](https://github.com/VanDalkvist/arc-loop/commit/3e5c54fae9c40f1a5d35aa50f5a44503f35b2cc2) | [Постановка 37, ISC-3](../../../.arc-loop/arcs/arc-000037/arc.json) обещала убрать ручной перенос реквизитов на поддерживаемом локальном средстве. [План 6763607](https://github.com/VanDalkvist/arc-loop/commit/6763607c7bcf6b1a9a8cebdd998957aa1ab7872c). Новая команда arc check объединила назначение, capture, deliver; [старое буквальное сравнение осталось](https://github.com/VanDalkvist/arc-loop/blob/3e5c54fae9c40f1a5d35aa50f5a44503f35b2cc2/src/modules/evidence-delivery/index.ts#L9-L25). [Тест установленного продукта](https://github.com/VanDalkvist/arc-loop/blob/3e5c54fae9c40f1a5d35aa50f5a44503f35b2cc2/scripts/acceptance/effect-recovery.mjs#L95-L105) снова использовал ту же заранее заданную строку. |
| **39 · 0.33.0** · [8668e71, 25 декабря 16:00 МСК](https://github.com/VanDalkvist/arc-loop/commit/8668e71f29ef9625035fd8775db0cdaa33b8133a) | [План fd3aef41](https://github.com/VanDalkvist/arc-loop/commit/fd3aef415d54406dfe10668b5080585ccaabbe92) и [ISC-1/2 39](../../../.arc-loop/arcs/arc-000039/arc.json) требовали убрать конкретную зависимость от Effect, позволив второму поставщику иметь собственный договор. [Код](https://github.com/VanDalkvist/arc-loop/blob/8668e71f29ef9625035fd8775db0cdaa33b8133a/src/modules/evidence-delivery/index.ts#L85-L95) убрал hardcode и вместо него начал выбирать активный вычислительный сенсор по буквальному равенству check.criterion и measurement.criterion в каталоге. То есть сняли знание специального текста из ядра, но сам механизм сравнения сохранили. |

Git фиксирует автора c3a82ff3 как Vanya, 3e5c54fa и 8668e71f как VanDalkvist; во всех трёх случаях аккаунт GitHub — VanDalkvist. Это учётная запись коммитов, не достоверная идентификация человека или конкретного агента, выполнявшего арки. Имя исполнителя не подтверждено просмотренными публичными историческими материалами.

## Кто формирует measurement.criterion сегодня

Автор поставщика задаёт строку в своём манифесте:

```json
"measurement": {
  "contract": "effect-file-no-errors",
  "criterion": "Effect diagnostics report no errors for the assigned file.",
  "entry": "./contract",
  "input": "input",
  "interpret": "interpret"
}
```

[Точный файл Effect](https://github.com/VanDalkvist/arc-loop/blob/781c9a9f29dfdf58bac76abc9f7d767a2572ac30/src/tools/effect-quality/tools.json#L26-L32). У [Arch Boundary](https://github.com/VanDalkvist/arc-loop/blob/781c9a9f29dfdf58bac76abc9f7d767a2572ac30/integrations/arch-boundary/tools.json#L19-L25) строка другая: «AP-020 boundary sensor reports no finding for the assigned file.»

[SDK](https://github.com/VanDalkvist/arc-loop/blob/781c9a9f29dfdf58bac76abc9f7d767a2572ac30/src/modules/tool-sdk/index.ts#L24-L32) требует, чтобы criterion был непустым текстом. [Каталог](https://github.com/VanDalkvist/arc-loop/blob/781c9a9f29dfdf58bac76abc9f7d767a2572ac30/src/modules/project-tools/index.ts#L138-L154) переносит его без перевода и даже включает строку в fingerprint договора. То есть иная формулировка способна изменить идентичность договора при тех же функциях.

Далее:

1. Агент получает данные о доступных средствах через tools list, [prepare](https://github.com/VanDalkvist/arc-loop/blob/781c9a9f29dfdf58bac76abc9f7d767a2572ac30/src/modules/prepare/index.ts#L86-L93) или [описание tools call и MCP](https://github.com/VanDalkvist/arc-loop/blob/781c9a9f29dfdf58bac76abc9f7d767a2572ac30/src/modules/cli/project-tools.ts#L106-L112). Это детерминированное раскрытие строки.
2. Выбор средства исполнитель делает сам. [CLI arc plan](https://github.com/VanDalkvist/arc-loop/blob/781c9a9f29dfdf58bac76abc9f7d767a2572ac30/src/modules/cli/arc.ts#L25-L33) принимает массив строк checks. [Планировщик](https://github.com/VanDalkvist/arc-loop/blob/781c9a9f29dfdf58bac76abc9f7d767a2572ac30/src/modules/arc-actions/planning.ts#L37-L54) сохраняет каждый текст и назначает check-N; не обращается к каталогу и не связывает план с contract ID.
3. [При capture](https://github.com/VanDalkvist/arc-loop/blob/781c9a9f29dfdf58bac76abc9f7d767a2572ac30/src/modules/evidence-delivery/index.ts#L103-L117) ядро находит один активный sensor/computational, где `t.measurement?.criterion === check.criterion`. Нет совпадения — MEASUREMENT_TOOL_NOT_AVAILABLE; несколько — AMBIGUOUS_MEASUREMENT_CONTRACT. [При интерпретации](https://github.com/VanDalkvist/arc-loop/blob/781c9a9f29dfdf58bac76abc9f7d767a2572ac30/src/modules/evidence-delivery/index.ts#L55-L63) снова проверяет точное равенство.

Итого: агент может скопировать строку из каталога механически, но **штатный план не хранит отдельную явную привязку к идентификатору измерителя/договора**. Идентификатор check-N присваивается записи, а не сенсору. Равенство Unicode-строк является ключом привязки. Правильный смысловой пересказ на русском или английском не заменяет буквальное совпадение.

## Как это проверяли

- В [тесте 20](https://github.com/VanDalkvist/arc-loop/blob/c3a82ff3063b98feddc6ba75f68e63ea4c391682/src/modules/evidence-delivery/evidence.test.ts#L10-L23) поле criterion сразу заполнено экспортированной константой effectCriterion. Контрпробы относятся к адресу, ревизии, охвату, подмене и повторной доставке.
- В [установочном тесте 37](https://github.com/VanDalkvist/arc-loop/blob/3e5c54fae9c40f1a5d35aa50f5a44503f35b2cc2/scripts/acceptance/effect-recovery.mjs#L95-L105) fixture сам выбирает единственный известный сенсор и вставляет literal в checks.
- В [модульном тесте 39](https://github.com/VanDalkvist/arc-loop/blob/8668e71f29ef9625035fd8775db0cdaa33b8133a/src/modules/evidence-delivery/evidence.test.ts) проверки создаются напрямую из bindings[n].measurement.criterion; в [отдельном установленном consumer test Arch Boundary](https://github.com/VanDalkvist/arc-loop/blob/8668e71f29ef9625035fd8775db0cdaa33b8133a/integrations/arch-boundary/consumer.test.mjs#L39-L64) значение действительно берётся из обнаруженного каталога и детерминированно передаётся как checks: [contract.criterion]. Это показывает возможность механически заполнить поле с заранее выбранным ID сенсора.
- При этом в основном [установочном acceptance 39](https://github.com/VanDalkvist/arc-loop/blob/781c9a9f29dfdf58bac76abc9f7d767a2572ac30/scripts/acceptance/measurement-contracts.mjs#L47-L48) обе строки написаны константами; [сценарий 1](https://github.com/VanDalkvist/arc-loop/blob/781c9a9f29dfdf58bac76abc9f7d767a2572ac30/scripts/acceptance/measurement-contracts.mjs#L86-L101) сравнивает каталожные значения с ними, а [planArc](https://github.com/VanDalkvist/arc-loop/blob/781c9a9f29dfdf58bac76abc9f7d767a2572ac30/scripts/acceptance/measurement-contracts.mjs#L104-L113) кладёт одну из этих констант в checks. Реальные датчики и отрицательные исходы проверены, автоматический вывод применимости из произвольной формулировки задачи — нет.
- Не обнаружена отдельная приёмочная проверка перефразирования/связи смысла между произвольным критерием Turn и семантически подходящим сенсором. Код явно отвергает неточное совпадение. Не измерялось, насколько часто обычный агент сам выбирает подходящий инструмент и умеет механически перенести объявленную строку без подсказки.

## Отношение к наблюдению о поздних Run в 39

У родительского [плана 39](../../../.arc-loop/arcs/arc-000039/loops/loop-000001/turns/turn-000001/plan.json) четыре развёрнутых критерия продукта, ни один из которых не является literal договора Effect или Arch Boundary. Родительская работа проверяет общую способность продукта, а не отсутствие ошибки в одном файле. Даже если бы один текст совпал, arc check поддерживает лишь одну проверку в выбранном Turn. Установочные испытания создали отдельные fixture-арки с подходящими строками; затем результаты этих испытаний доставлены вручную в 39. Так возникает объективное различие между удобным маршрутом измерения в fixture и маршрутом работы над самим продуктом. Оно может объяснять позднее оформление, но не доказывает мотив автора или необходимость новой команды.

**Вывод для обсуждения:** доказана работа известного договора и детерминированная передача строки, не доказано общее сопоставление проверяемого намерения с измерителем. Это отдельные свойства. Настоящее расследование не меняет ни исходные арки, ни ISA, ни код.
