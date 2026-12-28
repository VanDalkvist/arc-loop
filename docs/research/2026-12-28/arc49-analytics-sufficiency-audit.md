# Достаточна ли аналитика Arc Loop для аудита собственной разработки?

28 декабря 2026 · независимая проверка после 44, 48, 49. Зафиксирован публичный снимок [54d45bc3](https://github.com/VanDalkvist/arc-loop/tree/54d45bc3a3a3723af15d0a954efcca90fb34b08f), native CLI исходников 0.40.1, Node 24.24.0, Effect 4.2.1, исходная история Git доступна. Это аудит read-only продукта и записей, **не новая приёмка исходных арок, не изменение Vision**.

## Вывод

**49-я убрала реальную ручную реконструкцию структурных фактов. Но она пока не заменяет сравнительный аудит сессий.** Структурный корпус пересчитан независимо и совпал с native history. Самый важный остаток — не ещё один график числа PASS, а доступ к первичным измерениям работы и к последующим уточнениям уже принятого результата.

Сильный контрпример: `history case arc-000048` возвращает точную неизменяемую оценку с числами 565→234 секунд и 79→43 действия. Однако в [поздней проверке первичных данных](arc48-session-check.md) значения 606,112→264,260 секунд и 85→46 пар вызов/ответ; исходная оценка намеренно сохранена. Исправление уже зарегистрировано в [arc-loop.research.json](../../../arc-loop.research.json), но history case **не связывает** читателя с этим уточнением. Отдельно выполненный native `arc show arc-000048 --json` действительно вернул `research.items` с готовым указателем на `arc48-session-check.md` (15 источников). Значит у продукта информация уже есть, доступна одним дополнительным обращением + чтением источника. Это конкретный дополнительный ручной переход, не дефект хранения и не ложь самой оценки. Выигрыш одной пары не доказывает общую окупаемость или причинность.

## 1. Независимый структурный контроль

Отдельный вычислитель на Python прочитал только top-level `.arc-loop/`, не fixtures в docs. Для каждого assignment взял план, assignment, observations, result, проверил SHA256 точных байтов плана, назначения и наблюдений, совпадение множества идентификаторов checks; для каждой assessment evidence проверил resultSha256 и check ID. Для порядка использовал Git log --diff-filter=A и merge-base --is-ancestor по каждому пути; неоднозначное повторное появление путей не угадано. Latest verdict по максимальному decision ID; незаписанная оценка остаётся unassessed. Это независимый подсчёт **структуры**, не перепроверка всех 508 предметных утверждений и не новая приёмка.

| Что | Независимо | Native history |
|---|---:|---:|
| top-level native JSON | 763 | не заявляет суммарный счётчик |
| Арки (достигнутые / открытые / без оценки) | 41 (38 / 2 / 1) | оценки в runs; полный arc list в этом аудите прерван без результата |
| Арки с явным Vision linkage | 26/41 | case различает recorded vs отсутствие связи |
| Run / checks | 127 / 508 | 127 / 508 |
| PASS / FAIL / INCONCLUSIVE / NOT_RUN / BLOCKED | 315 / 73 / 39 / 80 / 1 | совпало |
| SATISFIED / FAILED / INCOMPLETE | 66 / 39 / 22 | совпало |
| Ссылки всех оценок на Run/check | 295/295 hash/id согласованы | 295, 57 assessments, distinct cited results 71 |
| Нарушения сверенных цепочек | 0 | integrity ok, 127 verified |
| Typed measurement в observations | 0/508 | явное absence для выбранных case |
| Assignment опубликован строго раньше observation / тот же commit / неизвестно | 87 / 39 / 1 | на проверенных выборках совпало |
| Plan опубликован строго раньше assignment / тот же commit / неизвестно | 99 / 26 / 2 | объединены источники plan, отдельной проекции такого порядка нет |

Отдельный [полный реестр 41 арки](arc49-analytics-sufficiency-coverage.json) показывает для каждой ссылку на latest assessment, исходы всех её прогонов и наличие записанной связи с ISA. Никаких исторических связей не добавляли. Три оставшихся: 26 и 47 open, 51 ещё без оценки и прогонов. По address результата в текущем снимке нет повторной доставки, 127 distinct delivery content по native; **это не означает 127 независимых задач или исполнителей**. 61 Run отрицательный/неполный, 22 incomplete; не суммировать эти два пересекающихся списка.

## 2. Повторный запуск native CLI

Все команды выполнены из точного Git checkout, через `node src/composition/arc-loop.ts history ... --revision <pin> --json`, read-only source. Для исторического среза менялся только --revision. Фактически выполнено с установленными pinned зависимостями (`npm ci --ignore-scripts`). `git status --porcelain` до/после чист; это проверка отсутствия tracked изменений, не новый inode/mtime аудит. Повтор полного runs дал байт-идентичный результат (SHA256 prefix 188353b38162cbfd); compare 41→43 тоже (4b58c84e3d3a8e70). Дополнительная проба `arc list --json` долго не вернула результата; остановлена вручную, exit 130. Доступность команды установлена из интерфейса, полнота её выдачи не подтверждена в этом прогоне; независимый реестр построен напрямую из JSON. Отдельно MCP эта проверка не повторяла, у [ревью 0.39.1](arc49-rat/review-0.39.1.md) есть 9 пар CLI/MCP.

| Вызов | Результат |
|---|---|
| runs --revision e39e47c | 96 Run / 353 checks, все пять исходов совпали со старой [базой](../2026-12-27/run-analytics-and-capability-growth.md) |
| runs, sample 37–43,46 | 26/158; 98 PASS,22 FAIL,10 INCONCLUSIVE,27 NOT_RUN,1 BLOCKED |
| vision v4→v5 | 10 archive, 3 add; active 38→31, confirmed 8→6; revoke пусто, падение числа не регрессия |
| vision v30→v31 | только ISC-39, 24→25/46 |
| vision v37→v44 | 26→32/50, +ISC-27,44,55,56,57,58, без revoke, archive, changed condition |
| compare 41→43 | 2/3→3/3 Git ordering; unequal tasks, handoff unknown, causality/time/quality withheld |
| case 43 | reached, ISC-39 confirmed, 48/49/40 open; pending пусто |
| runs --arcs arc-999999 | exit 0; explicit MISSING_ARC issue, missingArcs=[arc-999999]; отсутствующее не должно стать «нулевым успешным прогоном» |

Полный runs в двух прогонах ~0,9–1,1 секунды и 622437 UTF-8 bytes stdout (внутренняя параллельность других probes влияет на время); case 44/48/49 около 10–12 секунд, 61,6/74,6/83,0 KB. Это разовая диагностическая заметка, не benchmark и не причинная оценка стоимости агента. Full output подходит машинному потребителю, но дорог для непосредственного чтения. Следить за actual payload, временем до ответа, количеством ручных переходов на одном вопросе, а не оптимизировать строки произвольно.

## 3. Новые арки: что именно видно без SQLite

| Арка | Run / checks | PASS / FAIL / INCONCLUSIVE / NOT_RUN / BLOCKED | Assignment раньше observation | Vision итог |
|---|---:|---:|---:|---|
| 44 | 4 / 16 | 14 / 0 / 0 / 2 / 0 | 2/4, остальные same | ISC-44,27 confirmed |
| 48 | 12 / 72 | 25 / 2 / 9 / 36 / 0 | 5/12, остальные same | ISC-55,56 confirmed |
| 49 | 4 / 20 | 20 / 0 / 0 / 0 / 0 | 4/4 | ISC-57,58 confirmed |

Во всех трёх case: availability записана для snapshot distribution, invocationOrContract not_recorded_in_native_records, observedApplication unknown, recipientResult recorded local assessment (не независимый факт истины), transfer unknown. Это корректная граница; в 48 есть отдельное подтверждение конкретного переиспользования по первичному отчёту и редактору, но native projection не классифицирует его как факт transfer. Аналогично [аудит 43](../2026-12-27/arc-43-session-comparative-audit.md) восстановил фактический Guide/Sensor, а [47](arc-47-session-comparative-audit.md) показал повторное review Vision без подсказки; ни одно не следует из timestamps git или числа connected tools.

49: [pre-registered questions](arc49-rat/questions.md), [key](arc49-rat/key.md), [reader response](arc49-rat/reader-answer-7855881.md) и [independent review](arc49-rat/review-0.39.1.md) сохраняют исходную проверку 18→4 ручных соединения при одинаковой точности. Это один контролируемый набор вопросов, а не доказанная экономия на каждом типе аналитики. Отдельные три SQLite аудита проверяют реальную сессию; здесь не открывали raw private traces и не подменяли их числами из скриншота.

## 4. Матрица достаточности

| Вопрос владельца | Статус | Уже отвечает | Граница |
|---|---|---|---|
| Stock продукта | sufficient | history vision; changes + denominator + verification chain | Не истинность внешнего наблюдения и не число независимых выпущенных возможностей |
| Все арки и статус | partial | history runs + native arc list; 41/38/2/1 | history runs не перечисляет обещание 51 без Run; использовать arc list, не новая таблица хранения |
| Исходы, повторные Run и negative evidence | sufficient | 127/508 и 295 ссылок; все пять outcomes | 127 distinct delivery addresses ≠ 127 independent tasks |
| Границы сопоставимости и Git chronology | sufficient | history compare + case ordering; 87/39/1 | Фактическое время работы, actor и handoff unknown |
| Изменение решения и источник | partial | history runs/vision proof + case; arc show/research index | Поздняя поправка результата 48 отсутствует в case, присутствует в research manifest |
| Доступность харнесса | partial | history case availability snapshot_distribution default/bundled/config | Не исторический stock реально применённых коробочек |
| Фактический вызов и использование | not_supported | all three case invocationOrContract not_recorded; observedApplication unknown | Сессия/первичный trace; 0 typed measurement из 508 |
| Результат получателя и независимый перенос | partial | recorded local assessment; global confirmations separate; transfer unknown | Независимый квалифицированный факт и условия сравнения из внешнего источника |
| Объём ручной работы и стоимость | partial | 49 historical RAT 18→4 at same answers | 48 primary 606.112→264.260s,85→46 calls; history does not calculate them; no $/tokens |
| Семантическая связь новых арок с прежними достигнутыми ISC | partial | case linkedCriteria + vision delta; old unlinked preservation requires actual plan/read of prior criteria | 50's native negative fixture evidence not inferred from global count |

**Sufficient** относится к указанной структурной задаче; partial означает, что требуется дополнительный уже существующий источник или понятный ручной переход; not_supported не означает невозможность проверки вне native.

## 5. Какие гипотезы стоит проверять следующими

1. **Самая малая полезная доработка: связать результат с более поздними исследованиями и фактами через существующий research index.** Не переписывать immutable assessment, не делать свободный текст истинным автоматически. Отобразить отдельно recorded verdict и последующее evidence/correction с адресом; на 48 из одной case projection получить правильные 606,112→264,260 и 85→46 и возможность открыть исходный self-report. Если достаточно уже существующего arc show + research reference, переиспользовать этот путь. Контроль — прежние 43/47 открытые пробелы не исчезают.
2. **Дополнительный источник реальных событий, когда он уже есть.** Проверить, достаточно ли публичных обезличенных graph/audit reports 41/43/47 и трёх новых сессий, привязанных к точной revision/arc/run/role/source. Различать отсутствие trace, наблюдаемый вызов, применение, результат, независимый перенос. Сохранить read-only и permission boundary; сырой SQLite не нужен в продукте и не публикуется. Не заводить capture, collector, дополнительную обязательную запись для агента. Выигрыш измерить фиксированными вопросами на 43/48/49 с/без существующего источника.
3. **Удешевить чтение, если проблема воспроизводится.** Сравнить native output текущих 622 KB с существующими выборками/case и компактной проекцией тех же данных; не потерять источники, отрицательные Run, unknown. Разделить текущий размер, latency и число ручных join; на одинаковой задаче повторить RAT. Git log/merge-base дорого на case — только после замера отделять алгоритмический выигрыш Git batching от Effect.
4. **Без отдельных новых стадий:** existing arc list/vision/history/arc show остаются точками входа. Проверить normal path на неизменность старых ISC21/42/52 по [50-й](vision-preservation-across-arcs.md). Не требовать заполнения всех метрик; показывать gap, если нужного факта нет.

Положительные факты новой аналитики сохранены; границы 26/47 не исчезли. Никаких новых команд, обязательных ручных действий, изменений product, Vision или assessments не сделано. Доказательство общей причинной окупаемости, новые независимые семантические оценки всех 508 проверок, standalone MCP на 0.40.1 и дополнительный profiling NOT_RUN.

**Контекст:** источник проекта pin выше; рабочие правила Projects Home 8321a3a1 (MAIN-001, Development-first, MOD-001, NATIVE-001), канонический context-recovery d23c9464, проект AGENTS/README/skill и прежние исследования 49/50/43/47; read-only audit, отдельные агенты восстанавливают сессионные данные. 

## Дополнение: проверка достаточности слоя поведения

Повторный аудит исходных экспортов выявил, что структурные проекции не содержат полного фактического каталога команд, живой конфигурации инструментов, связки signal → action и различия между настоящим переносом и доставкой возможностей. Три старых session graph пропускали фактические Guide/Sensor вызовы; в Arc48 реальные вызовы скрыты в оболочке codemode. [Восстановление слоя поведения](arc-loop-harness-behavior-evolution.md) · [история доступности](arc-loop-harness-capability-history.md) · [машинная матрица](arc-loop-harness-behavior-evolution.json). Это дополнительные разрешённые исследовательские артефакты, не результаты новых native history команд. Проверка не вводит обязательной ручной записи; сначала сравнивается пригодность существующих связей и новых фактов для независимого читателя.
