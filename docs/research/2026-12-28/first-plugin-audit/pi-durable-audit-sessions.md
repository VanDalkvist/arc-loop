# Pi Durable Audit — первая реальная проверка самого producer

[Срез 0bd18daf](https://github.com/VanDalkvist/pi-durable-audit/tree/0bd18daf4b486f543945ac64e979af97398c66ea); одна native arc, три loops, восемь runs; decision-000002 reached 9/9. Это локальная приёмка, не global ISA.

| Роль | Тред | Raw / ATIF entries | ATIF pairs | Raw details.calls items |
|---|---:|---:|---:|---:|
| Ведущий | 44497 | 513 / 500 | 239 | 33 |
| Ревьюер | 44525 | 299 / 299 | 141 | 162 |
| Нативный reader | 46203 | 503 / 500 | 257 | 14 |
| Метрики и фазы | 46211 | 274 / 274 | 123 | 167 |
| Исследование reuse | 44511 | 197 / 197 | 85 | 166 |

Полные raw pairs lead 244 (245 calls; одна unmatched), native reader 258. 16 записей вне prefix этих двух. Все пять sensor accepted. Map four (44497,46203,46211,44511) rejected on nullable reasoning; 44525 accepted. Суммарно 542 metadata array items в recognized codemode shape, не количество успешных операций: status следует считать отдельно. `nested.callCount=0` в каждом ATIF. Для 44497 есть 64 входа, phase cap 32, все 32 с no-final-stop-before-next-input.

## Нативная арка и отрицательные прогоны

| Run | PASS | FAIL | NOT_RUN | INCONCLUSIVE |
|---|---:|---:|---:|---:|
| Исходное исследование | 0 | 0 | 9 | 0 |
| Reader | 2 | 0 | 7 | 0 |
| Metrics | 2 | 0 | 7 | 0 |
| ATIF | 4 | 0 | 2 | 3 |
| Review 0.2.0 | 6 | 3 | 0 | 0 |
| Review 0.2.1 | 6 | 3 | 0 | 0 |
| Review 0.2.2 | 9 | 0 | 0 | 0 |
| Review 0.2.3 | 9 | 0 | 0 | 0 |

Actual prepare 45190→45194 five defaults (isa draft guide/review, semver guide, git release observation/claim). Из явно найденных выражений handler `tools call` не установлен (не доказано отсутствие других способов). Plan 45391→45393, assign 45455→45457; reuse 45471→45480 после assignment, но дискуссия уже 45038→45048 и thread created раньше — не заявлять проспективность всей работы.

ATIF turn plan 46772→46774; три assign 46807→46833 15:19:54 UTC до implementation. 47586→47590 wrapper error, 47611→47623 повтор. Actual review dispatch: 49579→50593 0.2.0, 51487→52209 0.2.1, 52263→52424 0.2.2, 54586→54723 0.2.3; четыре независимых адресных review после публикаций 7d4a085,2805630,9685071,0729ffa. Review phases 648153,381342,249428,238333 ms — scope менялся, не causal speed. Reached 52451→52453; позже parent real check поймал sectionKeys. 0.2.3 поправка скрывает пути секций и сохраняет count. Код 17:14:06, plan 54573→54575 в 17:14:10 после fix, но до reassignment 54582→54584 и independent dispatch; observe 54725→54735 SATISFIED, assess 54737→54739 reached. Последние 13 entries lead после cap 54761…55343, edge 54826/54828/54830. Не терять chronology.

Реальное reuse Effect Scope, ATIF v2, native Pi/Chord из исследованной экосистемы. Это использование готовых возможностей, не приобретённый навык с доказанным переносом. История сохранила оба FAIL. [Decision 2](https://github.com/VanDalkvist/pi-durable-audit/blob/0bd18daf4b486f543945ac64e979af97398c66ea/.arc-loop/arcs/arc-000001/assessments/decision-000002/arcAssessment.json).

Вывод: реальный consumer обнаружил две новые несовместимости: false privacy rejection и lost nested metadata; reader cap скрывает хвост. Prior tests полезны, но не гарантируют пригодность длинной траектории. Не делаем новый обязательный gate; следующий эксперимент обязан включить реальный длинный тред и raw paired metadata control.
