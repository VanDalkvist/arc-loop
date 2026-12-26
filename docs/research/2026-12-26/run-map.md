# Arc Loop · что изменилось за 17 прогонов

26.12.2026 · [срез 4e9fafd](https://github.com/VanDalkvist/arc-loop/tree/4e9fafda5036b90bd2ca34534884dcfb5702691c) · [карта наблюдения](arc-41-session-map.md) · [разбор двух Run 39](../2026-12-25/arc-39-run-comparison-and-assignment-fit.md) · [граф 41](arc-41-graph.json).

**Стало легче продолжить чужую работу и проверить, какой именно результат получен. Самостоятельная передача до начала проверки пока не доказана.** В 41 назначение дважды опубликовано раньше ответа, но только однажды возникло до передачи — после явного указания. В 39 внешне безупречные 4/4 скрывали дефект. Поэтому смотрим, что изменилось после возражения, а не ранжируем агентов по зелёным клеткам.

## Что получил следующий исполнитель

Порядок — по поставке возможностей, не по номеру. 🟢 все проверки Run прошли · 🔴 есть FAIL · 🟡 нет FAIL, но ответ неполный. Черта разделяет вопросы, не версии. «Раньше» = коммит назначения — строгий предок коммита наблюдений.

| Арка → поставка | Было → стало | Run в истории | Раньше | Что проверили на практике |
|---|---|---|---:|---|
| 37 → 0.29 | Разрозненные команды → единая группа `arc` | 🔴 🟢 | 2/2 | 0.28: 1 PASS, 8 FAIL, 17 NOT_RUN. Новый путь: 26/26, включая восстановление. Не 25 дефектов. |
| 38 → 0.31 | Возврат по памяти → карточка с ожидающим ответом | 🟢 │ 🟡 🟢 🟡 🟢 | 4/5 | Первый успех автора не заменил передачу. Последний оператор сам исправил неверный JSON и доставил факт по нужному адресу. |
| 42 → 0.32 | Можно склеить сумму и валюту из разных запусков → один полный Run | 🔴 🟢 | 2/2 | «100 USD» + «90 EUR» не дают «100 EUR». Разбиение обещания на два слабых плана остаётся риском. |
| 39 → 0.33.2 | Правило одного поставщика → общий договор измерения | 🟢 🟢 | 0/2 | 4/4 → 4/4. Ревью между ними обнаружило, что можно сменить интерпретирующий экспорт. Второй объект задан SHA архива, первый — Git-ревизией. |
| 40 → 0.34.1 | Каталог и ручной перенос → выбор сенсора и точный план | 🔴 🔴 🟢 | 0/3 | 1 → 2 → 5 PASS из 5. Исправлена подмена договора при том же имени. |
| 41 → 0.35.2 | Первая страница опыта → полный указатель и подсказка к моменту выбора | 🔴 🔴 🟢 | 2/3 | 2 → 3 → 5 PASS из 5. Вернули недостающие подсказки, в том числе перед новым вопросом начатой арки. |

**17 Run, 118 проверок:** 9 полных, 6 с отказом, 2 неполных Run. Отдельно по проверкам: 72 PASS, 16 FAIL, 6 INCONCLUSIVE, 23 NOT_RUN, 1 BLOCKED. В 10/17 назначение опубликовано раньше наблюдений, в 7/17 вместе. Все шесть арок получили `reached`; ранние отрицательные факты сохранены. Выборка целевая, задачи и объём проверок разные. Это не рейтинг версий или моделей.

## A · как шла разработка

**✓** наблюдаемое действие · **△** ограничение или вмешательство · **×** установленное расхождение · **?** данных нет. Для 38 здесь первый автор, а не более поздний оператор. Для 40 — опубликованные записи, не реконструкция сеанса. В столбцах версии **результата**: при разработке агент мог пользоваться предыдущей версией либо текущими исходниками.

| Этап | 38 | 39 | 40 | 41 |
|---|---|---|---|---|
| 1. Вход | ✓ сессия | ✓ сессия | ? отчёт | ✓ сессия; карта прочитана |
| 2. Ориентация | ✓ `arc show` | △ три неверных входа, затем полный ID | ? | ✓ прямой JSON, не карточка |
| 3. Развилка | ✓ изучил исходники `prepare` | ✓ память и договор 45 | ? видимость подсказки | △ первая подсказка дошла, следующие две отфильтрованы |
| 4. Опыт | ссылки в плане | 8 ссылок | ссылки в обоих планах | 7 в первом; влияние не изолировано |
| 5. До правки | ✓ план, ready | ✓ план, ready | ✓ план до поставки; ? первая правка | ✓ три плана до правок |
| 6. Возражение | △ понадобилась отдельная передача | × дефект за 4 PASS → ремонт | × подмена и неоднозначный выбор → ремонт | × два отказа неавтора → две правки |
| 7. Назначение | после авторской пробы | оба после измерений | ? три совместных коммита | △ до передачи 1/3 |
| 8. Приёмка | △ позже независимая проба | ✓ повтор на точном архиве | ✓ установленный тег | ✓ повтор неавтора и два потребителя |
| 9. Завершение | × два подтверждения без мандата исключены из активной истории | ✓ 2 вопроса о полномочиях, 1 сохранённый вывод | `reached`, 4 связи разобраны позднее | `reached`, `vision compare`, 3 условия без вывода |

[Граница полномочий в 38](https://github.com/VanDalkvist/arc-loop/commit/102784d) · [поведение 39](../2026-12-25/arc-39-run-and-tool-review.md) · [контрпример 40](../2026-12-25/arc-40-independent-binding-counterexample.md) · [поведение 41](arc-41-session-review.md) · [время и факты 41](arc-41-steering-evidence.md). Подтверждение Vision другим принимающим позднее не приписано автору.

## B · что изменилось у потребителя

| Сопоставимая проба | До | После | Граница |
|---|---|---|---|
| [Выбор измерения](../2026-12-25/arc-40-cold-operator-evidence.md) | 0.33.2: 7 карточек, текст проверки перенесён вручную | [0.34.1](../2026-12-25/arc-40-selected-contract-verification.md): выбран сенсор, проверка записана из договора | И старый оператор находил нужное средство. Не доказано ускорение. |
| [Обнаружение опыта](arc-41-steering.md) | 0.34.1: показано 12/15, другие доступны дальше | 0.35.2: 15/15 на тех же данных | Видимость, не применение |
| [Момент](arc-41-verification.md) | 0.35.1: после первого вопроса нет приглашения к планированию | 0.35.2: оно есть и при новом вопросе; ожидающий возврат важнее | Получатель может обрезать ответ |
| [Отключение](arc-41-verification.md) | До 0.35 нет этого guide | После отключения старый MCP может показывать имя, вызов отклонён; новая сессия скрывает | Не считать старую версию провалившей ещё не существовавший шаг |
| [Суждение](arc-41-session-review.md) | 0.35.0: два разных решения на похожих входах | 0.35.2: вновь различили квитанцию и полученное содержимое | Обратиться к опыту просили. Эффект именно guide не доказан. |

```mermaid
sequenceDiagram
    actor A as Автор 41
    participant C as CLI
    participant G as Git
    actor R as Принимающий
    rect rgb(255,224,224)
        A->>R: Виток 1 · передача 00:48:53
        A->>C: arc assign 01:00:25
        C-->>A: первое назначение, позже удалено до Git
        A->>G: замена и наблюдения вместе
    end
    rect rgb(255,244,204)
        A->>R: Виток 2 · передача 01:36:43
        A->>C: arc assign 01:37:37
        A->>G: назначение раньше наблюдений
    end
    rect rgb(217,243,226)
        A->>C: Виток 3 · arc assign 01:52:03
        A->>G: назначение 01:52:22
        A->>R: передача с адресом 01:52:33
    end
    rect rgb(255,244,204)
        R-->>A: ручная сверка возврата, не автоматическая связь
    end
```

**Как повторять сравнение.** Брать фиксированный срез и собственные Run арки, не запуск теста внутри фикстуры. Для каждой пары путей найти первый `A` в [git log](https://git-scm.com/docs/git-log), сверить родство коммитов и SHA-256 по цепочке plan → assignment → observations → result. Для поведения — только чтение SQLite текущей сессии, по разговору и паре вызов → ответ; не считать текст фикстуры исполнением. Перепроверены 110/110 пар автора 38, 270/270 автора 39, 313/313 автора 41, отдельно ревьюер 117/117 и операторы. Равно числу ответов, а не успехов. Сырые журналы не публикуются.

Контрольные точки, МСК: 38 — `prepare` из dist 12:59:14, назначение 12:59:27; 39 — испытания начаты 15:52:55 и 15:56:16, назначение 16:07:37; второй архив 16:37:18, назначение 16:43:53. В 41 ранний коммит есть во втором и третьем витках, а последовательность противоположна. В первом Git [не сохранил раннюю попытку](arc-41-superseded-assignment.json).

**Следующая проверка для 43/44:** после прерывания восстановить два ответа на разные вопросы по одной сборке, пришедшие в обратном порядке. Считать верные сопоставления, потерянные отказы и лишние повторы. Не требовать нового измерения, если разбирается уже полученный отчёт.

## Все прогоны · перейти к первоисточнику

Адрес — **арка.вопрос.виток.прогон**. Щёлкните адрес для плана, полоску — для наблюдений, итог — для результата, хеш — для коммита. Символы по порядку проверок: **✓** PASS · **×** FAIL · **?** INCONCLUSIVE · **–** NOT_RUN · **!** BLOCKED. «=» — первое появление назначения и ответа вместе. Порядок строк — по арке и адресу, не по часам.

| Адрес | Проверки | Итог | Назначение | Ответ |
|---|---|---|---|---|
| [37.1.1.1](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000037/loops/loop-000001/turns/turn-000001/plan.json) | [`××××✓×–×–––×––––––––×–––––`](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000037/loops/loop-000001/turns/turn-000001/runs/run-000001/observations.json) | [FAILED](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000037/loops/loop-000001/turns/turn-000001/runs/run-000001/result.json) | [beb14b2](https://github.com/VanDalkvist/arc-loop/commit/beb14b26e59ef0e48384d49f1998d3dc55defec4) | [8934334](https://github.com/VanDalkvist/arc-loop/commit/8934334c1dacbc71b859ad429d6bc074193ba50d) |
| [37.1.1.2](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000037/loops/loop-000001/turns/turn-000001/plan.json) | [`✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓✓`](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000037/loops/loop-000001/turns/turn-000001/runs/run-000002/observations.json) | [SATISFIED](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000037/loops/loop-000001/turns/turn-000001/runs/run-000002/result.json) | [ea4c79f](https://github.com/VanDalkvist/arc-loop/commit/ea4c79f31b39360a8f5785432c19f971aa232541) | [e6af8a8](https://github.com/VanDalkvist/arc-loop/commit/e6af8a8062c1a281ce7d1d281ec215145c46f888) |
| [38.1.1.1](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000038/loops/loop-000001/turns/turn-000001/plan.json) | [`✓✓✓✓`](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000038/loops/loop-000001/turns/turn-000001/runs/run-000001/observations.json) | [SATISFIED](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000038/loops/loop-000001/turns/turn-000001/runs/run-000001/result.json) | [c967688](https://github.com/VanDalkvist/arc-loop/commit/c967688afc39c3f8072c4d814888f449f6338557) | = |
| [38.2.1.1](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000038/loops/loop-000002/turns/turn-000001/plan.json) | [`?✓✓✓`](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000038/loops/loop-000002/turns/turn-000001/runs/run-000001/observations.json) | [INCOMPLETE](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000038/loops/loop-000002/turns/turn-000001/runs/run-000001/result.json) | [8e6cbb0](https://github.com/VanDalkvist/arc-loop/commit/8e6cbb0a0be221d970692072d3db956c2ba8d5db) | [094d2a9](https://github.com/VanDalkvist/arc-loop/commit/094d2a9ce476f80f059bd4f9d164cf9c3b3e24e9) |
| [38.2.1.2](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000038/loops/loop-000002/turns/turn-000001/plan.json) | [`✓✓✓✓`](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000038/loops/loop-000002/turns/turn-000001/runs/run-000002/observations.json) | [SATISFIED](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000038/loops/loop-000002/turns/turn-000001/runs/run-000002/result.json) | [4515e78](https://github.com/VanDalkvist/arc-loop/commit/4515e78b2b8d0e2f755353cd39df8dcf7b70d4e7) | [094d2a9](https://github.com/VanDalkvist/arc-loop/commit/094d2a9ce476f80f059bd4f9d164cf9c3b3e24e9) |
| [38.2.1.3](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000038/loops/loop-000002/turns/turn-000001/plan.json) | [`!–––`](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000038/loops/loop-000002/turns/turn-000001/runs/run-000003/observations.json) | [INCOMPLETE](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000038/loops/loop-000002/turns/turn-000001/runs/run-000003/result.json) | [5724158](https://github.com/VanDalkvist/arc-loop/commit/572415880637a160cbfe6b1f143f60a9fc6572b0) | [54de333](https://github.com/VanDalkvist/arc-loop/commit/54de333c86d688479518c18f6a4f4c9151c6e62b) |
| [38.2.1.4](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000038/loops/loop-000002/turns/turn-000001/plan.json) | [`✓✓✓✓`](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000038/loops/loop-000002/turns/turn-000001/runs/run-000004/observations.json) | [SATISFIED](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000038/loops/loop-000002/turns/turn-000001/runs/run-000004/result.json) | [54de333](https://github.com/VanDalkvist/arc-loop/commit/54de333c86d688479518c18f6a4f4c9151c6e62b) | [269c9bb](https://github.com/VanDalkvist/arc-loop/commit/269c9bbea49bef22678bcd1e16f205009671eac2) |
| [39.1.1.1](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000039/loops/loop-000001/turns/turn-000001/plan.json) | [`✓✓✓✓`](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000039/loops/loop-000001/turns/turn-000001/runs/run-000001/observations.json) | [SATISFIED](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000039/loops/loop-000001/turns/turn-000001/runs/run-000001/result.json) | [b3681cc](https://github.com/VanDalkvist/arc-loop/commit/b3681cc590c99d340740219eace1221761986ffd) | = |
| [39.1.1.2](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000039/loops/loop-000001/turns/turn-000001/plan.json) | [`✓✓✓✓`](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000039/loops/loop-000001/turns/turn-000001/runs/run-000002/observations.json) | [SATISFIED](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000039/loops/loop-000001/turns/turn-000001/runs/run-000002/result.json) | [e88a456](https://github.com/VanDalkvist/arc-loop/commit/e88a4564087e6e48f0030f5acb50460e9863fc27) | = |
| [40.1.1.1](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000040/loops/loop-000001/turns/turn-000001/plan.json) | [`??✓?×`](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000040/loops/loop-000001/turns/turn-000001/runs/run-000001/observations.json) | [FAILED](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000040/loops/loop-000001/turns/turn-000001/runs/run-000001/result.json) | [7fdd47e](https://github.com/VanDalkvist/arc-loop/commit/7fdd47efd5aaf93681459c6d4fe7fdcf410341b1) | = |
| [40.1.1.2](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000040/loops/loop-000001/turns/turn-000001/plan.json) | [`✓××✓×`](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000040/loops/loop-000001/turns/turn-000001/runs/run-000002/observations.json) | [FAILED](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000040/loops/loop-000001/turns/turn-000001/runs/run-000002/result.json) | [094bad8](https://github.com/VanDalkvist/arc-loop/commit/094bad8f0d15825c1e132a68cf8b5f3a0260af92) | = |
| [40.1.2.1](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000040/loops/loop-000001/turns/turn-000002/plan.json) | [`✓✓✓✓✓`](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000040/loops/loop-000001/turns/turn-000002/runs/run-000001/observations.json) | [SATISFIED](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000040/loops/loop-000001/turns/turn-000002/runs/run-000001/result.json) | [bb9b21d](https://github.com/VanDalkvist/arc-loop/commit/bb9b21db320712de3ba6077c9d7d9b1d511bdd61) | = |
| [41.1.1.1](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000041/loops/loop-000001/turns/turn-000001/plan.json) | [`××✓✓?`](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000041/loops/loop-000001/turns/turn-000001/runs/run-000001/observations.json) | [FAILED](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000041/loops/loop-000001/turns/turn-000001/runs/run-000001/result.json) | [5842398](https://github.com/VanDalkvist/arc-loop/commit/584239893d679987b1a16b93e8860ba6ed650cf8) | = |
| [41.1.2.1](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000041/loops/loop-000001/turns/turn-000002/plan.json) | [`✓×✓✓?`](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000041/loops/loop-000001/turns/turn-000002/runs/run-000001/observations.json) | [FAILED](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000041/loops/loop-000001/turns/turn-000002/runs/run-000001/result.json) | [f8f8f1e](https://github.com/VanDalkvist/arc-loop/commit/f8f8f1e716277c4ecbf9a4ac352a51b6715b4010) | [2568c39](https://github.com/VanDalkvist/arc-loop/commit/2568c396a1c8fcc79a3a0337eb20013ce96c7f8f) |
| [41.1.3.1](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000041/loops/loop-000001/turns/turn-000003/plan.json) | [`✓✓✓✓✓`](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000041/loops/loop-000001/turns/turn-000003/runs/run-000001/observations.json) | [SATISFIED](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000041/loops/loop-000001/turns/turn-000003/runs/run-000001/result.json) | [015a4b2](https://github.com/VanDalkvist/arc-loop/commit/015a4b2f04f1d7ad7d9eea34487c364cdc5a466a) | [2631d46](https://github.com/VanDalkvist/arc-loop/commit/2631d46f05524968c719ee09b46633ce5b85a58b) |
| [42.1.1.1](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000042/loops/loop-000001/turns/turn-000001/plan.json) | [`–×––`](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000042/loops/loop-000001/turns/turn-000001/runs/run-000001/observations.json) | [FAILED](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000042/loops/loop-000001/turns/turn-000001/runs/run-000001/result.json) | [28505ee](https://github.com/VanDalkvist/arc-loop/commit/28505ee7c3b3e2a69132ee5763e014918d437648) | [5095ab3](https://github.com/VanDalkvist/arc-loop/commit/5095ab35f55488d4e303241e155bb4d1af679f83) |
| [42.1.1.2](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000042/loops/loop-000001/turns/turn-000001/plan.json) | [`✓✓✓✓`](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000042/loops/loop-000001/turns/turn-000001/runs/run-000002/observations.json) | [SATISFIED](https://github.com/VanDalkvist/arc-loop/blob/4e9fafda5036b90bd2ca34534884dcfb5702691c/.arc-loop/arcs/arc-000042/loops/loop-000001/turns/turn-000001/runs/run-000002/result.json) | [9e9e31d](https://github.com/VanDalkvist/arc-loop/commit/9e9e31d696db628f2b0ab7fa7aa0aa0b451ac3fd) | [04783ab](https://github.com/VanDalkvist/arc-loop/commit/04783ab18e5b3b35ce6e8e5b9bb5465d7deb9628) |
