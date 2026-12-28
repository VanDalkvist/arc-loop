# 44 · Intent Continuity — независимый аудит сессии

28.12.2026 · [зафиксированный срез main 54d45bc3](https://github.com/VanDalkvist/arc-loop/tree/54d45bc3a3a3723af15d0a954efcca90fb34b08f) · [карта событий и связей](arc-44-session-graph.json). Доказательства: только разрешённый экспорт этой арки, публичные поручения, вызовы и ответы, Git. Не публикуются сырой экспорт, личные пути, внутренние рассуждения, токены или не относящиеся к работе материалы. Никаких изменений продукта, ISA и оценок.

**Главное:** первый кандидат получил 5/5 PASS, но независимая проверка нашла настоящий дефект интерпретации истории. Автор сам получил ответ, исправил два замечания новым витком, вернулся с независимым 3/3 и подтвердил два связанных условия Vision. Улучшение независимой передачи относительно 41 сохранилось; самостоятельность выросла в организационном смысле (без координатора-посредника), но цена ручного восстановления и ожидания ещё видна. Не доказано, что именно Arc Loop вызвал ускорение или что новый преемник без брифа справится всегда.

## 1. Источник и границы

SQLite read-only/immutable: `arc-44.sqlite`, 2 748 416 bytes, SHA-256 `1c5344b79d9f6925065dcccabd6f0bbffb798c335fd6d732b8d0414538d797dd`, quick_check=ok. 716 entries, 2 conversations: developer 504, reviewer 212. Пересчитаны toolCall и toolResult по точному ID, без чтения внутреннего reasoning. Один вызов может содержать несколько операций. Время UTC (МСК +3), по timestamps сообщения, не CPU. Экспорт содержит входящие уведомления других исполнителей, поэтому не все 401 вызов являются чистой ценой 44-й; вызовы внешнего координатора/49-й/51-й не присоединены.

| Роль | Вызовы с ответами | Состав | Ошибки оболочки |
|---|---:|---|---:|
| Автор (298, 298 matched) | 298/298 | bash 257, codemode 17, read 16, write 7, edit 1 | 3 |
| Неавтор (103, 103 matched) | 103/103 | codemode 95, edit 6, write 2 | 2 |
| Всего | **401/401** | 2 треда | 5 |

Совпадает с предоставленной сводкой. Ошибка оболочки не равна дефекту продукта. В частности первая отправка wait:true прервана лимитом 900 с, а reviewer продолжал работу; ещё есть ошибка python-кодировки, ошибка вызова скрипта reviewer и лимит времени его команды. Результат не потерялся.

## 2. Сравнение по этапам

| Этап | Предыдущий наблюдаемый ориентир | 44 | Вывод |
|---|---|---|---|
| Ориентация | 47 читала prepare перед plan | Читались arc show 24/37, Vision, предыдущие исследования; prepare --moment planning 22:21:22 | 🟢 найден контекст до плана; не доказано влияние каждого урока |
| План | 43 и 47 проспективные планы | 2/2 plans в Git до соответствующих изменений, первый [1c77b45](https://github.com/VanDalkvist/arc-loop/commit/1c77b45) 22:28:13, второй [5a47d02](https://github.com/VanDalkvist/arc-loop/commit/5a47d02) 23:29:21 после D-1/D-2 | 🟢 проверяемая постановка, исходное обещание сохранено |
| Внешнее назначение | 41: 1/3 до handoff, 0/3 полных адресов; 43 и 47: 3/3 оба | 2/2 до handoff, 2/2 полных адресов | 🟢 прямой handoff без coordinator relay; это было явно поручено |
| Авторское назначение | 47: 3/3 после измерений, commit с facts | 2/2 assignment и observations впервые в одном коммите, после выполнения проверок | 🟡 не проспективно; план до работы есть |
| Переносимый урок | 43 получил точный сигнал guide/sensor, 47 не доказала приобретение | lesson-000016 разрешён и открыт; 22:29:14–21 прочитал установленную Effect Schema.d.ts, затем Schema.Record/Union в реальном продукте | 🟢 штатный API применён; ⚪ причина выбора/приобретение не доказаны |
| Независимое ревью | 47 выявило дефект стабильного кода | 0.38.0: 5/5 PASS + D-1, D-2; исправление 0.39.2: 3/3 PASS | 🟢 дефект не спрятан; 🟡 исходные PASS не означали отсутствие дефекта |
| Возврат | 43/47 восстанавливали точный инструмент | первый wait timeout; далее INSTRUMENT_MISMATCH, восстановление исходной ревизии без повторного ревью | 🟡 ручное действие, 🟢 результат сохранён |
| Завершение Vision | 43 не вывела linked ISC; 47 2/2 open до итогов | два самостоятельных confirm до итогового сообщения (ISC44, ISC27) | 🟢 reached→подтверждение наблюдалось после 46; мандат и ревью были заданы |

Время от первого поручения 22:17:20.897 до публикации первого плана 22:28:13 ≈10:52 (41 11:01; 43 8:50; 47 6:10). До итоговой локальной оценки около 92:52 (23:50:13), до первого итогового сообщения 96:11 (23:53:32). 41 reaches 96:29; 43 reaches 76:56; 47 open 93:43. Различны задачи, версии, объём и условия: сравнение не доказательство скорости. Непосредственное ожидание reviewer: 23:08:40 → 23:26:17 ≈17:37; 23:38:54 → 23:47:34 ≈8:40. Это две проверки разных кандидатов/разного задания, не измерение ускорения.

## 3. Реальные Run, назначения и независимое исправление

[Арка](../../../.arc-loop/arcs/arc-000044/arc.json) обещает восстановление намерения и проверенной потребности после изменения Vision. Вторая петля — не новая цель, а исправление найденного дефекта.

| Loop / адрес | Авторский Run | Независимый Run | Assignment → получение входа → сохранённый факт (UTC) |
|---|---|---|---|
| 1 · 0.38.0 / 78bf88b | 4 PASS, 1 NOT_RUN, INCOMPLETE | 5 PASS, два замечания | [a681e32](https://github.com/VanDalkvist/arc-loop/commit/a681e32) 23:08:20 → 23:08:40 → [c983c3b](https://github.com/VanDalkvist/arc-loop/commit/c983c3b) 23:28:53 |
| 2 · 0.39.2 / 2fad3ec, tag 1a5e98a | 2 PASS, 1 NOT_RUN, INCOMPLETE | 3 PASS, исправления подтверждены | [4810c63](https://github.com/VanDalkvist/arc-loop/commit/4810c63) 23:38:25 → 23:38:54 → [48a85be](https://github.com/VanDalkvist/arc-loop/commit/48a85be) 23:49:50 |

4 completed Run records, 16 checks = 14 PASS + 2 NOT_RUN; 2 author INCOMPLETE, 2 independent SATISFIED. 26/26 links recomputed from exact GitHub file bytes: 2 plan→loop, 4 assignment→plan, 4 observation→assignment, 8 result→assignment/observation, 8 assessment→result and cited PASS ID. Final [assessment](../../../.arc-loop/arcs/arc-000044/assessments/decision-000001/arcAssessment.json) cites eight independent facts. This establishes structural integrity, not truth of every prose claim.

First review exposed D-1: malformed append-only Vision decision history rejected by compare/arc show, but vision show --decision still rendered plausible canonical/firstVersion. D-2: report text attributed appliedLessons to arc assess/vision compare, when full lesson is shown by memory show, resolved references by arc show and compact index by prepare. D-3 noted discovery from Arc44 research via other sources, not direct decision pointer. Both D-1/D-2 separately represented in plan 2, fixed in released source and docs; second reviewer checked negative fixture, valid history and CLI/MCP parity. [First review](arc44-verification/independent-review-0.38.0.md) · [Re-review](arc44-verification/independent-review-0.39.2.md).

Boundaries: nonauthor had task/brief/plan; cold read not fully blind. Complete 131-test run on exact Git clone not repeated by reviewer: 124 pass + 7 git-dependent skips in extraction, history.test 11/11 on clone, author 131/131. Candidate source 2fad3ec vs real tag 1a5e98a, tag acceptance separately executed (decisionsSincePin 30). Don't silently combine source and tag or treat all assertions as independently proven. Integration date is not acceptance.

**Transient recovery:** first directly sent call 23:08:24 wait:true hit 900s timeout at 23:23:40; reviewer finished 23:26:17 and author received result. At 23:27:55 observe refuses INSTRUMENT_MISMATCH (underlying command output, wrapper not error); detached original instrument 9b7aa3c 23:28:18 and saved original run 23:28:25. No new assignment or reviewer test rerun. Second send 23:38:39 returned successfully. The fail-closed check protected result provenance; it cost manual recovery and was explicitly requested in initial instructions, not fully autonomous discovery.

## 4. Intent continuity and closure

On actual 24/37/44, independent reader used native show/compare/prepare and source material to separate checked three intents from untested manual transfer, accepted arc grouping vs rename-only, late decision and need, lineage and explicitly null authors/motives. Product lookup and access does not prove reading; in this trace actual source reads exist. No positive case of new skill acquisition for 47; no recurrence of prior audit-scope gap for 26. [Existing narrow cross-arc analysis](arc-47-26-after-44-49.md) remains valid.

23:50:13 local reached; 23:50:32 compare; 23:50:44 and 23:51:18 author reviews produced [ISC-44 confirm](../../../.arc-loop/vision/reviews/review-979052/criterionReview.json) (v40) and [ISC-27 initial confirm](../../../.arc-loop/vision/reviews/review-022096/criterionReview.json) (v41); at 23:51:49 [a third review](../../../.arc-loop/vision/reviews/review-569832/criterionReview.json) refined verification text on ISC-27 (v42; same confirmed condition). Final compare before report. Original contribution 3 local→2 distinct global conditions restored. This is actual confirmation after reached, with independent grounds and ordinary mandate, not same as automatic mutation. A later owner-authorized wording revision of ISC-27 appears in v42; v44 counts 32/50. No extra confirmation or revision made in this audit.

## 5. Достаточность аналитики 49-й именно на 44-й

| Что нужно узнать | Native JSON может дать | Чего из него не получить |
|---|---|---|
| Что обещано и что подтверждено | arc, plans, assessment, exact current/pinned Vision and reviews, 8 evidence links | прочитал ли другой исполнитель найденный источник |
| 4 Run и 16 checks, 14 PASS + 2 NOT_RUN | Да; raw outcomes, integrity and referenced result | D-1 surfaced as prose despite all first reviewer checks PASS; no typed defect severity/history of wrapper failures |
| Внешний handoff своевременен? | Git addition times, assignment/observation order 2 earlier/2 same commit | actual receipt moments, full address in instruction, explicit roles, direct vs coordinator, timeout |
| Стоимость/перенос | available lesson/tool, evidence links, prior and current confirmed criteria | 401 matched calls, waiting, rework stages, actual read and transfer, comparative quality/time causality |

Native history projection is useful for reproducible stock and audit linkage; not a replacement for session facts when comparing actual behavior. In this audit executed SQLite and read/verified native Git JSON, not installed 0.40.1 CLI history (NOT_RUN on read-only isolated host; separate independent analytics audit owns execution). No claim that an absence in projection is a zero in trace. Recommended next check for analytics: compare native answer to this table using same pinned corpus, score which claims require external trace and which exact reduction in manual joins is achieved. Do not invent durable call logs or add obligatory manual data entry to agents merely to close a coverage gap.

**Pareto:** retain direct addressed assignment and post-reached linked reviews; inspect opportunity to record/restore assignment before actual work and make exact instrument recovery cheaper. A separate history metric for reviewer findings versus PASS could be valuable if it can be computed without another manual reporting ritual; do not treat five wrapper errors as five product failures. Retain all negative and unknown facts. No evidence that raw tool count measures agent intelligence or cost per task.

Method: context recovery, existing 41/43/47 comparative audits (applied exact handoff IDs, distinct author/independent chronology, role-bound comparison, noncausal use of time), native-first and read-only review of the pinned project. Project scope only; no new development arc, no ISA change.

## 6. Поведение харнесса, а не только соблюдение протокола (дополнение аудита)

**Результат:** Arc44 действительно использует накопленные механизмы Arc Loop, но не наблюдается применения независимых подключаемых Guide, Sensor или Gate в обычной работе. В этом случае агент самостоятельно проводит навигацию, формирует план, делегирует ревью, восстанавливает инструмент и подтверждает Vision. Есть реальные сигналы ядра; называть их вызовами подключённых средств нельзя.

Полный [машиночитаемый инвентарь команд, матрица доступности и события](arc-44-harness-usage.json) содержит адреса строк SQLite (вход/ответ) и публичные версии исходников. [Карта](arc-44-session-graph.json) дополнена семантическими узлами применения, отсутствия вызова и связями с действиями. Источник тот же, что в §1. Состав команд извлечён из всех 401 пар, а не из финального отчёта. Команды просмотра, фактическое исполнение, синтетические проверки, вложенные программы, чтение исходника и упоминания не смешиваются.

### 6.1. Версии и фактическая доступность средств

* У автора стартовая `.agent-tools/node_modules/.bin/arc-loop --version` вернула **0.32.0**, тогда как `node src/composition/arc-loop.ts --version` — **0.37.4** (SQLite 22297→22305). До первого плана использовались обе точки входа. Присутствие нового исходника рядом не обновляет старую установленную команду.
* Старый `--llms` рекламирует 5 leaf actions (21992→21995); на исходнике 0.37.4 `prepare --json` вернул `tools.status=not_requested,total=5, guide=2,sensor=2,gate=1,disabled=0, items=[]` (22391→22405). Это наличие каталога, не использование средств. `prepare --moment planning` затем вернул 15 уроков (22524→22537), а не результат guide/sensor.
* Состав [v0.32.0](https://github.com/VanDalkvist/arc-loop/blob/v0.32.0/package.json), [v0.37.4](https://github.com/VanDalkvist/arc-loop/blob/v0.37.4/package.json), [v0.38.0](https://github.com/VanDalkvist/arc-loop/blob/v0.38.0/package.json), [v0.39.2](https://github.com/VanDalkvist/arc-loop/blob/v0.39.2/package.json) показывает: defaults остаются release-evidence и isa-quality; дополнительные пакеты поставляются, но не включаются самим фактом упаковки. В исходнике 0.37.4 фактический count согласуется с defaults; для каждого снимка ревьюра отдельная полная конфигурация не напечатана. Отсутствие команды подключения не доказывает невозможность подключения в других проектах.

| Средство | 0.32.0 | 0.37.4 | 0.38.0 / 0.39.2 | Наблюдаемый вызов оператором |
|---|---|---|---|---|
| semver-change-guide (Guide) | рекламируется | default | default | нет |
| git-release-observation (Sensor) | рекламируется | default | default | нет |
| git-release-claim (Gate) | рекламируется | default | default | нет |
| isa-draft-guide (Guide) | рекламируется | default | default | нет |
| isa-draft-review (Sensor) | рекламируется | default | default | нет |
| effect-file-diagnostics (Sensor) | поставляется отдельно | не default | не default | нет |
| outcome-review (Sensor) | поставляется отдельно | не default | не default | нет |
| experience-guide (Guide, арка 41) | не в дистрибутиве | не default | не default | нет |
| harness-change-guide (Guide, арка 43) | не в дистрибутиве | не default | не default | нет |
| harness-repetition-sensor (Sensor, арка 43) | не в дистрибутиве | не default | не default | нет |

Файлы тестов и CHANGELOG содержат имена подключаемых средств; автор читал код `tools call experience-guide`, тесты вызова и отключения (SQLite 22940), но в записи нет операторского выполнения листового action. В полном тестовом наборе отдельные тесты могут реально вызывать leaf tools в disposable fixtures. Это проверка продукта, не применение средства в данной арке. Прямое ревью неавтором выполнялось через внешнюю оркестрацию, не через пакет outcome-review. Решение о Git release получено ручными командами git/pack, не сигналом git-release-claim.

### 6.2. Инвентарь наблюдаемых команд

В таблице **нижняя доказательная граница** явно видимых исполнений/попыток с ответом, в том числе help/schema, реальные снимки и непосредственные fixture-пробы. Смешанные скрипты не позволяют установить exit каждого дочернего процесса. Два неисполненных `arc show` из-за интерполяции codemode и одно неисполненное `arc observe` из-за Python encoding не входят в count. Счётчик «явные отказы» — только распознаваемые отдельные продуктовые отказы, не все ошибки тестов. Развёрнутые списки и версия/роль/область в JSON. Вклад тестовых вложенных вызовов отдельно, без двойного подсчёта wrapper как команды пользователя.

| Команда | Автор | Ревьюер | Явные отказы |
|---|---:|---:|---:|
| `--llms` | 1 | 0 | 0 |
| `--version` | 4 | 2 | 0 |
| `acceptance script` | 3 | 3 | 0 |
| `arc assess` | 1 | 2 | 0 |
| `arc assign` | 5 | 2 | 0 |
| `arc create` | 0 | 1 | 0 |
| `arc list` | 1 | 2 | 0 |
| `arc observe` | 6 | 2 | 1 |
| `arc plan` | 3 | 0 | 0 |
| `arc show` | 18 | 13 | 1 |
| `memory list` | 2 | 1 | 0 |
| `memory show` | 0 | 3 | 0 |
| `npm check` | 7 | 3 | 0 |
| `npm ready` | 2 | 0 | 0 |
| `prepare` | 3 | 4 | 0 |
| `vision compare` | 8 | 8 | 0 |
| `vision record` | 0 | 2 | 0 |
| `vision review` | 3 | 0 | 0 |
| `vision show` | 9 | 27 | 2 |

Всего 151 явная группа исполнения (76 автор, 75 ревьюер, с развёрнутыми петлями и отдельными вложенными прямыми вызовами, включая 6 запусков acceptance и 12 npm-проверок). **Не трактовать как число процессов, полное число команд или стоимость работы**: 6 успешных запусков installed acceptance отдельно развёрнуты в 262 дочерние CLI/MCP-команды по зафиксированному коду [0.38.0](https://github.com/VanDalkvist/arc-loop/blob/v0.38.0/scripts/acceptance/intent-transfer.mjs) и [0.39.2](https://github.com/VanDalkvist/arc-loop/blob/v0.39.2/scripts/acceptance/intent-transfer.mjs). Их область fixture / historical snapshot / MCP parity; это измерение покрытия теста, не перенос в новое рабочее дело. Полный `npm test` не предоставляет журнал отдельных вызовов из каждого теста: не включены неподтверждённые динамические обращения. Не объединять эти числа с 401 парами внешних toolCall/toolResult.

### 6.3. Сквозные цепочки «сигнал → действие»

| Возможность (источник) | Что фактически прочитал/вызвал | Следующее наблюдаемое действие | Граница |
|---|---|---|---|
| Контекстная подготовка (40) | `prepare --isc ISC-44`, `prepare`, `prepare --moment planning` (7 обращений суммарно, 3 автор, 4 ревьюер) | Чтение истории 24/37, plan с lessonRefs; в планировании ревьюера первый parser ошибочно искал lessonId вместо id, ответ давал 15 items; затем memory list/show. | Частично снимает поиск адресов; сырые файлы и Python-проекции остаются. Guide отдельно не вызван. |
| Проектный опыт (41) | Автор читает lesson-000016 как raw JSON, затем индекс; ревьюер извлекает appliedLessons 16/3/17/11 в candidate и полный lesson. | Различает три уже проверенных намерения и *непроверенную* ручную передачу связей, возвращает это в выводе. | Реально восстановлено намерение; явного вызова experience-guide нет; перенос выбора к независимому новому делу не доказан. |
| Сохранение инструмента и адреса Run | 23:27:55 `arc observe` exit 2 INSTRUMENT_MISMATCH (27253→27255) | 23:28:18 detached 9b7aa3c, 23:28:25 повтор того же адреса проходит (27277→27283). | Не потребовалось повторять внешний review; восстановление рабочей копии вручную осталось. Это guard ядра, не harness-repetition-sensor. |
| Связанный Vision после reached (46) | 23:50:13 `arc assess` reached; compare, затем три `vision review` (27854/27862/27866). | Два новых подтверждения ISC44, ISC27; третья запись уточняет verification, не добавляет способность. allConcluded true. | В отличие от 43, не оставлена незакрытая связанная ISA; исходное поручение включало приёмку. Ни автоматической мутации, ни доказанного воздействия CTA в изоляции. |
| Effect-native (47) | Читает установленную Schema.d.ts и применяет Record/Union в реальном модуле arc-research; effect-file-diagnostics как отдельный Sensor не вызван. | [Реальный код](https://github.com/VanDalkvist/arc-loop/blob/78bf88b/src/modules/arc-research/index.ts#L9-L22). | Использование готового API подтверждено; приобретение нового skill при независимом пробеле и экономия не доказаны. |
| Сохранение достигнутого (50) | `vision show --isc ISC-42` и прежние подтверждения из 37; `arc show` и snapshots сравниваются. | Проверки сохраняют исторические записи и distinction между подтверждением и архивом. | Наблюдаемы чтения, не отдельное доказательство влияния Arc50 или проверки всех прежних обещаний. |
| Intent Continuity (44, новое) | Реальный independent `arc show` с указателями, `vision show --isc/--decision`, compare; в первом кандидате дефект правдоподобного ответа на плохую историю. | D-1/D-2 → новый plan → явный отказ на inconsistent history; второй reviewer 3/3 и фактическая коррекция. | Реальная цепочка проверки кандидата; обычный независимый преемник следующего проекта пока не наблюдался. |
| История прогонов (49, появилась во время 44) | 0.39.2 содержит history, reviewer видит history.test в результате полного suite (27649→27655). | Операторского history-вызова в этой сессии нет. | Наличие в релизе или тесте не равно использованию; измерение уменьшения join не получено. |

### 6.4. Что уменьшилось, что осталось

* **Виден конкретный избежанный повтор:** одна независимая проверка после отказа записи не была запущена ещё раз. В 41 терялось первоначальное назначение, а здесь 44 — тот же адрес; 43 и 47 уже демонстрировали сохранение. Сравнение границ, не доказательство причинной экономии.
* **Предыдущая проблема 43 закрыта в сценарии 44:** три обычных вызова review завершили два связанные ISC без нового запроса владельца после reached. Это проверяемая демонстрация нового рабочего цикла 46. Ручные вызовы остаются, нет сравнимого измерения времени.
* **Доступные подсказки не стали автоматическими:** пять активных default leaf actions в стартовом каталоге, ноль наблюдаемых операторских leaf-вызовов; optional experience/harness packages не default. Отсутствие необходимости, неосознанность или выбор вручную не различимы без явного ответа агента. Поэтому «перестали пользоваться» нельзя утверждать для всех старых инструментов; конкретный переход наблюдаемого пакета Arc43 → отсутствие вызова в Arc44 виден, но сменились задача и активность пакета.
* **Новая функция Arc44 даёт адреса, но не отменяет чтение:** ревьюер пользовался и CLI, и raw Git файлами, сверял теги/архивы и сделал независимую проверку. Доказанного количественного исчезновения ручных join именно из-за этой функции нет. Показатель следующего исследования — одинаковый вопрос до/после, ручные чтения/joins и точность итогового ответа; никаких обязательных дополнительных действий на каждом Run.

Достаточность аналитики: нативные записи позволяют видеть планы, Run, готовность, итоговые связи и факт review, но не версии реально запущенных entrypoint, чтение каталога, выбор/отказ от leaf tool, причинный путь сигнала и ручные действия. Легковесный слой уже имеющейся трассы и её проверенные адреса дополняют native JSON. Сравнивать только сопоставимые сценарии, сохранять `unknown`, не превращать понятия Guide/Sensor/Gate в число вызовов без контекста и не требовать от исполнителей вручную повторять факты из SQLite.
