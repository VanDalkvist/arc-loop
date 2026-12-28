# Arc Loop Audit — история реализации и реальный первый аудит

[Репозиторий](https://github.com/VanDalkvist/arc-loop-audit/tree/563111c2) содержит пять сохранившихся native arc records (1,2,3,4,6); 1/2/3/6 reached, 4 unassessed. Draft 5 удалён в истории. Пять завершённых Run, 21 PASS, два назначения без observations. Не отождествлять один conversation со всей одной аркой; версии 0.1.0, 0.2.0, отрицательная 0.3.0, преждевременно размеченная 0.3.1, 0.3.2.

| Роль, тред | SQLite entries | ATIF entries | Пары raw / ATIF | Ошибки wrapper |
|---|---:|---:|---:|---:|
| Ведущий 37647 | 1181 | 500 | 544 / 234 | 9 |
| Ревьюер 37416 | 722 | 500 | 342 / 239 | 1 |
| Первичный reader 37770 | 297 | 297 | 142 / 142 | 2 |
| Карта / ATIF 37778 | 640 | 500 | 319 / 261 | 5 |
| SDK 37402 | 126 | 126 | 69 / 69 | 0 |

Всего полных raw пар 1416, 0 unmatched; reviewer prefix содержит одну оборванную пару. 3/5 неполны. Пять sensor accepted; map 37778 отказ PRIVACY_VIOLATION, остальные четыре приняты. Тред lead имеет 80 actual harness input, проекция 30 phases; reviewer 17 inputs, 10 phases; mapper 33 inputs, 20 phases. Стадии выведены из native арок и дат, не из фазовой эвристики.

## Эволюция по аркам и фактические границы

| Стадия | Вызовы автора (matched wrappers) / errors | Вызовы reviewer в том же временном окне |
|---|---:|---:|
| 1 — первоначальная проекция | 176 / 2 | 172 |
| 2 — реальная БД | 74 / 2 | 27 |
| 3 — выделение producer, ATIF | 248 / 3 | 116 |
| 4 — 0.3.1 | 32 / 1 | 21 |
| 5 draft | 6 / 0 | 0 |
| 6 — 0.3.2 | 8 / 1 | 6 |

Временные окна, не доказательство принадлежности каждого дела арке. 538 codemode + 4 read + 1 write + 1 edit у ведущего; текстовые callsites внутри оболочки не эквивалентны реально запущенным процессам.

* Arc1 plan 38073→38157 13:23:44 UTC; assign/observe в одной оболочке 43495→43505, уже после работы reviewer; assess 43515→43521, Git reached 14:34:11. Candidate review inputs 40958/42427/42972/43341 без полного Run address.
* Arc2 plan+assign 44975→44983 15:04:12 после reviewer intake 44205/44561. Не отмечать назначение до выполнения.
* Arc3 t1 assignment 45159→45169, опубликовано 15:06:30, addressed handoff 45210 15:06:35; t2 run1 46819→46867, публикация 15:20:05, addressed handoff 47645→47659. Run2 48178→48186, Git 15:32:09; точный отдельный адрес dispatch не найден. Candidate6–11 inputs 50415,52994,53333,53527,53729,53872 содержат run1, наличие run2 в приёмке не доказывает адресный handoff run2. Отказы observe 53990→53996 INVALID_MANUAL_OBSERVATION / INVALID_MEASUREMENT_INTERPRETATION / INVALID_MEASUREMENT_TARGET; 54046→54050 wrapper error; 54052→54062 SATISFIED, 54064→54072 reached 17:03:28. Отрицательные факты не скрывать.
* Arc4 plan+assign 54164→54174, Git assignment 17:10:59; tag 0.3.1 возник 17:29:05 до reviewer intake 54960 17:29:56 (адрес run1); нет native result/assessment. Не считать tag завершением.
* Arc5 draft создан 55148→55158 и затем убран; не делать из этого успешную арку.
* Arc6 plan+assign 55212→55218 17:36:28, публикация 17:36:43, addressed sends 55236/55242, intake 55249 17:37:51; observe/assess 55311→55321 17:39:53, reached, Git 17:40:18.

## Использование харнесса, изменения и основания

SDK worker фактически tools list/prepare/check (38982→38988,38998→39012), поэтому самостоятельная интеграция известна, перенос или вызов Guide/Sensor в обычной разработке этим не установлен. Mapper 39583/39591 записал источник и получил список active names, не доказательство handler invocation. Названные capability: effect-file-diagnostics, git-release-observation/claim, isa-draft-review, harness-repetition-sensor, outcome-review. Само присутствие инструментов не равно активации/вызову.

Переход к отдельному Pi Durable producer, затем ATIF происходил после родительских и пользовательских решений 45969/46167, план 46645; явные корректирующие действия 54210,54305/54413 и receipt 54821/54823 по sectionKeys. Это внешний наблюдаемый сигнал и коррекция, не доказательство автономного механизма Guide/Sensor.

ATIF теряет позднюю часть ведущего, включая значительную долю этих стадий. При этом source schema validation зелёная. Отдельно проверенный реальный consumer group падает на nullable reasoning в 37778. Полный first audit должен показывать эти границы и negative runs, не превращать частичную проекцию в успешную модель поведения.
