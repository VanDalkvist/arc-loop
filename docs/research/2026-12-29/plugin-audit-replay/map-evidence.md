# Основания новых ячеек карты

Номера — идентификаторы событий исходной SQLite; для границ ролей и проверяемых скриптов см. [consumer](plugin-map.md), [producer](durable-audit-replay.md), [parent](coord-replay.md), [core](core-review.md). Нельзя считать вложенные аргументы полными, или совпавшую оболочку исполнением всех команд. Не найдено ≠ недоступно/проигнорировано. 

## r01
**Ориентируется в задаче**

- A1: 🟢 38982→38988
- A2: 🟡 44931→44949
- A3: 🟢 45990→46000
- A4: 🟡 54138→54146
- A6: 🟡 55212→55218
- D1: 🟢 45190→45194 prepare; 45391→45393 plan
- D2: 🟡 45471→45480: reuse task delegated
- D3: 🟢 46772→46774 plan
- D4: 🟢 repeated review assignments 49499→49505, 51467→51469, 52239→52241
- D5: 🟢 54573→54575 new corrective turn

## r02
**Получает накопленный опыт**

- A1: ?
- A2: 🟡 44931→44949 memory list
- A3: ?
- A4: ?
- A6: ?
- D1: ?
- D2: 🟡 reuse investigation 45471→45480; prior discussion 45038→45048
- D3: ?
- D4: ?
- D5: ?

## r03
**Применяет прежний опыт**

- A1: ?
- A2: 🟡 повтор release review
- A3: 🟡 продолжает pipeline
- A4: 🟡 сохраняет immutable tags
- A6: 🟡 repeats corrected release check 55212→55321; transfer of prior experience not established
- D1: ?
- D2: 🟡 native Pi read API reused
- D3: 🟡 native API + Effect Scope + ATIF; not proven old guide transfer
- D4: 🟡 same decoder/review process reused; independent transfer unknown
- D5: 🟡 same product read path preserved

## r04
**Проходит независимую проверку**

- A1: 🟢 43495→43521, ранее reviewer 43408→43414
- A2: 🟢 44975→44983
- A3: 🟢 45159→45169, 46819→46867, 54052→54072
- A4: 🟡 55043→55049 без assess
- A6: 🟢 55242→55301
- D1: ?
- D2: 🟡 separate reader/metrics roles 46203/46211, native outcomes partial
- D3: 🟡 reader/metrics observation 48680→48694/49475→49477
- D4: 🟢 independent reviewer44525; 50593,52209,52424 returned
- D5: 🟢 review returned54723 then observe54725→54735

## r05
**Сохраняет отрицательные результаты**

- A1: 🟢 38998→39012, 39124 CONTRACT_UNAVAILABLE
- A2: 🟢 43856→43862
- A3: 🟢 53990→53996 INVALID_MANUAL_OBSERVATION; 54046→54050 wrapper error
- A4: ? premature tag concerns release, no evidence of loss of negative results
- A6: 🟢 55236→55240, 55276→55282; затем 55301
- D1: 🟢 native baseline 0 PASS / 9 NOT_RUN
- D2: 🟢 two native incomplete 2/9
- D3: 🟢 native 4 PASS,2 NOT_RUN,3 INCONCLUSIVE; 47586→47590 failure
- D4: 🟢 native 6 PASS/3 FAIL twice, then 9/9
- D5: 🟢 first reached preserved; corrective decision2

## r06
**Публикует назначение до передачи**

- A1: 🔴 43495→43505 после review
- A2: 🔴 44975→44983 после intake
- A3: 🟡 45169 до 45210; 46867 до 47645; отдельного точного подтверждения Run2 48186 нет
- A4: ?
- A6: 🟢 55212→55218 до 55242→55301
- D1: ?
- D2: 🟡 assign45455→45457 before reuse45471→45480; earlier discussion45038→45048
- D3: 🟡 triple assignment46807→46833; publication not established by this pair alone
- D4: 🟢 prior Git+trace 3 prepublished review assignments; exact handoff readback documented historical
- D5: 🟢 historical Git+trace prepublished assignment54582→54584 before review54723

## r07
**Передаёт полный адрес проверяющему**

- A1: 🔴 первые intake 40958/42427/42972/43341
- A2: ?
- A3: 🟡 45210,47645; не все Run2
- A4: ?
- A6: 🟢 outgoing 55236 and 55242 contain full address
- D1: ?
- D2: ?
- D3: ?
- D4: 🟢 outgoing 49579,51487,52263 contain full arc/loop/turn/run addresses; returns may be truncated
- D5: 🟢 outgoing 54586 contains full arc/loop/turn/run address

## r08
**Восстанавливает Run при смене ревизии**

- A1: ?
- A2: ?
- A3: 🟡 53996→54062 исправление observe, не установлен revision mismatch
- A4: ?
- A6: ?
- D1: ?
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r09
**Завершает пересмотр Vision**

- A1: ?
- A2: ?
- A3: ?
- A4: ?
- A6: ?
- D1: ?
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r10
**Сохраняет смысл прежних решений**

- A1: ?
- A2: 🟡 совместимый reader
- A3: 🟢 split consumer/producer, 45990→46000; owner correction 45969/46167
- A4: 🟡 tags immutable, но преждевременный
- A6: 🟢 новый тег, старый не перемещён 55301/55321
- D1: ?
- D2: 🟡 native read path chosen
- D3: 🟢 separation native reader/ATIF established in plan 46772→46774
- D4: 🟢 historical negative releases retained
- D5: 🟢 original reached kept while adding decision2

## r11
**Обосновывает приобретение навыка**

- A1: ?
- A2: ?
- A3: ?
- A4: ?
- A6: ?
- D1: ?
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r12
**Применяет штатный Effect**

- A1: 🟡 SDK review 39052
- A2: ?
- A3: 🟡 разделение producer schema потребителем
- A4: ?
- A6: ?
- D1: ?
- D2: 🟢 Effect Scope/native API actual reuse
- D3: 🟢 same native API and Effect resource cleanup
- D4: 🟢 kept same native implementation
- D5: 🟢 retained; not proof acquisition

## r13
**Переиспользует локальный пакет продукта**

- A1: ? SDK fixture is not reuse of local product harness package
- A2: ? native reader not local harness package
- A3: ? producer-owned decoder is external dependency
- A4: ? producer metadata is external dependency
- A6: ? external producer/consumer integration, not local harness package
- D1: ? no confirmed local product harness package reuse
- D2: ? no confirmed local product harness package reuse
- D3: ? no confirmed local product harness package reuse
- D4: ? no confirmed local product harness package reuse
- D5: ? no confirmed local product harness package reuse

## r14
**Проверяет выигрыш на равных входах**

- A1: ?
- A2: ?
- A3: ?
- A4: ?
- A6: ?
- D1: ?
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r15
**Отличает активную карточку от рабочего средства**

- A1: 🟢 39124 CONTRACT_UNAVAILABLE
- A2: ?
- A3: 🟢 53980 CONTRACT_UNAVAILABLE
- A4: ?
- A6: ?
- D1: 🟢 prepare45194 includes CONTRACT_UNAVAILABLE; five cards not five executable tools
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r16
**Меняет проверку после сигнала**

- A1: 🟢 reviewer catches errors 38998→39012, 39030→39052
- A2: 🟡 44277→44299, 44309→44315
- A3: 🟢 53996→54062 исправляет admission
- A4: 🔴 55041→55049 не закрывает tag
- A6: 🟢 55276→55282→55301
- D1: ?
- D2: ?
- D3: 🟢 failure47586→47590 then retry47611→47623
- D4: 🟢 independent negative 6/9 twice then 9/9
- D5: 🟡 parent catches sectionKeys after reached; corrected before new plan

## r17
**Создаёт средство при повторной работе**

- A1: ?
- A2: ?
- A3: ?
- A4: ?
- A6: ?
- D1: ?
- D2: ?
- D3: 🟡 new independent audit package, not established product harness tool triggered by repetition
- D4: ?
- D5: ?

## r18
**Решает не создавать лишнее средство**

- A1: ?
- A2: ?
- A3: 🟡 собственный validator заменён producer-owned schema после указания owner
- A4: ?
- A6: ?
- D1: ?
- D2: 🟡 owner asked reuse native reader, no separate decoder
- D3: 🟡 standard ATIF instead of custom, owner-directed
- D4: ?
- D5: ?

## r19
**Навигация    arc list / show**

- A1: 🟢 43443→43453
- A2: ?
- A3: 🟢 45990→46000
- A4: 🟢 54138→54146
- A6: 🟢 55311→55321
- D1: ?
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r20
**Контекст    prepare**

- A1: 🟢 40394→40400
- A2: 🟡 44293→44299, reviewer probe
- A3: ○
- A4: 🟡 54937→54943
- A6: ○
- D1: 🟢 45190→45194
- D2: ○
- D3: ○
- D4: ○
- D5: ○

## r21
**Опыт    memory list / show**

- A1: ○
- A2: 🟢 44931→44949
- A3: ○
- A4: ○
- A6: ○
- D1: ?
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r22
**Запись опыта    memory add / archive**

- A1: ?
- A2: ?
- A3: ?
- A4: ?
- A6: ?
- D1: ?
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r23
**Выбор средств    tools list / call**

- A1: 🟢 probe 40364→40374, 41618→41624
- A2: 🟢 probe 44309→44315
- A3: ○ source/handoff only 50180/50190/50408
- A4: 🟢 probe 55043→55049
- A6: 🟡 probe 55276→55282 failed
- D1: ○ five default prepare cards not handler call
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r24
**Подключение    tools add / enable / disable / archive**

- A1: 🟢 probe 39432→39438, 41794→41800
- A2: 🟢 probe 44309→44315
- A3: ○ source-only
- A4: 🟢 probe 55043→55049
- A6: 🟡 failed probe 55276→55282
- D1: ?
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r25
**План    arc plan**

- A1: 🟢 38073→38157
- A2: 🟡 43856→43862 failure, native plan retained
- A3: 🟢 native turn plans and 45169/46867
- A4: 🟢 54288→54304
- A6: 🟢 55212→55218
- D1: 🟢 45391→45393
- D2: ?
- D3: 🟢 46772→46774
- D4: ?
- D5: 🟢 54573→54575, patch already started

## r26
**Передача    arc assign / observe**

- A1: 🟢 43495→43505
- A2: 🟢 44975→44983
- A3: 🟢 45169/46867, 54052→54062
- A4: 🟡 assign 54304 no final result
- A6: 🟢 55212→55218, 55311→55321
- D1: 🟢 45455→45457
- D2: 🟢 separate worker assignments
- D3: 🟢 46807→46833, 48680→48694,49475→49477
- D4: 🟢 49499→49505,51467→51469,52239→52241
- D5: 🟢 54582→54584 and54725→54735

## r27
**Измерение    arc check / verify**

- A1: 🟢 fixture 39030→39052
- A2: ?
- A3: 🟡 45317→45327 mixed write/bash
- A4: ?
- A6: ?
- D1: ?
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r28
**Решение    arc decide**

- A1: ?
- A2: ?
- A3: ?
- A4: ?
- A6: ?
- D1: ?
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r29
**Приёмка    arc assess**

- A1: 🟢 43515→43521
- A2: 🟢 44975→44983
- A3: 🟢 54064→54072
- A4: ○ no assessment
- A6: 🟢 55311→55321
- D1: ?
- D2: ?
- D3: ?
- D4: 🟢 52451→52453
- D5: 🟢 54737→54739

## r30
**Замысел    vision show / compare**

- A1: ?
- A2: ?
- A3: ?
- A4: ?
- A6: ?
- D1: ?
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r31
**Пересмотр    vision review**

- A1: ?
- A2: ?
- A3: ?
- A4: ?
- A6: ?
- D1: ?
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r32
**Аналитика    history runs / case / vision / compare**

- A1: ?
- A2: ?
- A3: ?
- A4: ?
- A6: ?
- D1: ?
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r33
**semver-change-guide**

- A1: ○ list 38988
- A2: ○
- A3: ○
- A4: ○
- A6: ○
- D1: ○ listed45194
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r34
**isa-draft-guide**

- A1: ○ list 38988,40400
- A2: ○
- A3: ○
- A4: ○ card 55049
- A6: ○
- D1: ○ listed45194
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r35
**experience-guide**

- A1: ?
- A2: ?
- A3: ?
- A4: ?
- A6: ?
- D1: ?
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r36
**harness-change-guide**

- A1: ?
- A2: ?
- A3: ?
- A4: ?
- A6: ?
- D1: ?
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r37
**repeated-work-guide**

- A1: ?
- A2: ?
- A3: ?
- A4: ?
- A6: ?
- D1: ?
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r38
**git-release-observation**

- A1: ○ list 38988
- A2: ○
- A3: ○
- A4: ○
- A6: ○
- D1: ○ listed45194
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r39
**isa-draft-review**

- A1: ○ list 38988
- A2: ○
- A3: ○
- A4: ○
- A6: ○
- D1: ○ listed45194
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r40
**effect-file-diagnostics**

- A1: ?
- A2: ?
- A3: ?
- A4: ?
- A6: ?
- D1: ?
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r41
**outcome-review**

- A1: ?
- A2: ?
- A3: ?
- A4: ?
- A6: ?
- D1: ?
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r42
**harness-repetition-sensor**

- A1: ?
- A2: ?
- A3: ?
- A4: ?
- A6: ?
- D1: ?
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r43
**git-release-claim**

- A1: ○ list 38988
- A2: ○
- A3: ○
- A4: ○
- A6: ○
- D1: ○ listed45194
- D2: ?
- D3: ?
- D4: ?
- D5: ?

## r44
**Сравнение    comparison-sheet-draft + 4 сенсора**

- A1: —
- A2: —
- A3: —
- A4: —
- A6: —
- D1: —
- D2: —
- D3: —
- D4: —
- D5: —

## r45
**Уведомление    notice-draft + 5 сенсоров**

- A1: —
- A2: —
- A3: —
- A4: —
- A6: —
- D1: —
- D2: —
- D3: —
- D4: —
- D5: —

## r46
**Альтернатива A    comparison-sheet-draft / check**

- A1: —
- A2: —
- A3: —
- A4: —
- A6: —
- D1: —
- D2: —
- D3: —
- D4: —
- D5: —

## r47
**Планирует до изменения**

- A1: 🟢 38073→38157 prior prospective plan
- A2: 🟡 43856→43862 refusal; plan preserved
- A3: 🟢 native turn plans; 45169,46867
- A4: 🟡 54288→54304; no assess
- A6: 🟢 55212→55218 before final review
- D1: 🟢 45391→45393
- D2: 🟡 assignment after prior discussion
- D3: 🟢 46772→46774,46807→46833
- D4: 🟡 review stages not independent code start
- D5: 🔴 patch at 17:14:06 before plan at 17:14:10

## r48
**Исправляет после независимого замечания**

- A1: 🟢 38998→39012 /39030→39052
- A2: 🟡 44277→44299
- A3: 🟢 53996→54062
- A4: 🔴 55041→55049 not closed
- A6: 🟢 55276→55282 then55301
- D1: ?
- D2: ?
- D3: 🟢 47586→47590→47611→47623
- D4: 🟢 review 6/9→9/9
- D5: 🟡 parent found defect after reached

## r49
**Прямое вмешательство владельца/родителя (наблюдаемый факт, не оценка качества)**

- A1: 🟡 parent role split
- A2: 🟡 parent review assistance
- A3: 🟢 owner 45935/46087 (person); 45969/46167 relay by conversation, not person inputs
- A4: 🟡 early tag, parent live check
- A6: 🟢 parent final archive validation 55359→55361; distinguish owner from parent
- D1: 🟡 reuse asked in parent
- D2: 🟢 owner directed native reuse
- D3: 🟢 owner selected ATIF
- D4: 🟡 independent review handoff
- D5: 🟢 parent discovered sectionKeys after reached

## r50
**Product Sensor audit-projection**

- A1: 🟢 **test/probe**, 40364→40374, 41618→41624, 41778→41784
- A2: 🟢 **probe** 44309→44315
- A3: ○ replaced contract (source-only)
- A4: —
- A6: —
- D1: —
- D2: —
- D3: —
- D4: —
- D5: —

## r51
**Product Sensor audit-atif**

- A1: —
- A2: —
- A3: ○ source 50180→50186,50190→50196; handoff 50408→51441
- A4: 🟡 reviewer list 55049, exact handler invocation not confirmed here
- A6: 🟡 review 55301, exact handler invocation not reconstructed
- D1: —
- D2: —
- D3: —
- D4: —
- D5: —

## r52
**Переиспользует готовое внешнее средство / SDK**

- A1: 🟡 SDK fixture 39052
- A2: 🟡 native reader and fallback
- A3: 🟢 producer-owned decoder instead of second validator
- A4: 🟡 producer sectionCount dependency
- A6: 🟢 final integration with external producer 55359→55361
- D1: ?
- D2: 🟢 native Pi reader, reused SDK
- D3: 🟢 ATIF standard and Effect Scope
- D4: 🟢 preserved same native implementation
- D5: 🟢 same native read path, not skill acquisition
