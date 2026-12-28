# Очередь улучшений после первого живого аудита

Выполнение передано владельцу. Это предложения отдельных арок, не новые native Arc IDs и не подтверждённое исправление. Каждый результат проверять на той же замороженной базе, на малой synthetic негативной fixture и на независимом чтении; не вводить ручных обязанностей для рабочих агентов. Приватный SQLite остаётся у владельца, публичны только метаданные/derived findings.

## P0. Arc Loop Audit — валидный документ должен проходить карту

**Факт:** 29/29 producer validation, 29/29 sensor, 21/29 comparison map. 8 отказов: 1,21913,21921,37778,44497,44511,46203,46211. Два из них source-complete (44511,46211); частичность не виновата. [report/index.mjs L353–386](https://github.com/VanDalkvist/arc-loop-audit/blob/v0.3.2/modules/report/index.mjs#L353-L386): запрещённый key reasoning/output допускается только number. Разрешённый producer contract `entries[].usage.reasoning=null` означает unknown, sensor принимает. Все восемь имеют эту же причину. Изолированная synthetic probe фактически воспроизвела проблему, не публикуя source:
```js
// relative to producer/consumer installed exact tags
const x = JSON.parse(readFileSync('producer/modules/contract/fixtures/narrow-input.json','utf8'));
x.threads[0].entries.find(e=>e.usage).usage.reasoning = null;
const atif = encodeAuditAtif(x, computeMetrics(x));
// validate ok; auditAtif({atif}) ok; buildComparisonMap(...) throws PRIVACY_VIOLATION.
```
**Достигнуто, когда:** 29/29 валидных metadata-only ATIF проходят обе независимые поверхности; unknown остаётся null/unknown, не 0; настоящие содержательные reasoning/output, произвольные forbidden fields, приватные пути и canaries отвергаются. Устранить несовместимость на узких полях схемы, не отключать privacy guard. Общее правило sensor-admitted metadata-only documents vs map, с явными documented operational limits.

## P0. Pi Durable Audit — реально записанные вложенные вызовы включены в проекцию

**Факт:** [projection.mjs L232–270](https://github.com/VanDalkvist/pi-durable-audit/blob/v0.2.3/modules/reader/src/projection.mjs#L232-L270) читает только `model[0].nestedCalls`; при реальном codemode tool result данные находятся в `model[0].details.calls`. 13 scoped developer/reviewer тредов содержат 1681 result row и 2324 array items с id/name/status (не количество subprocesses). Примеры complete тредов: 21921 253 items (250 ok/3 error), 27951 20 ok; обе проекции observed nested.callCount=0. 37647 797 items (779 ok/18 error) в полном источнике, не сравнивать его total с prefix. Lead Pi 44497 33 ok, reviewer 44525 162, edge 46203 14, metrics 46211 167, reuse 44511 166.

Синтетический recognized codemode shape (проверен через projectEntry): `{kind:'pi.tool-result',model:[{role:'toolResult',toolCallId:'c1',toolName:'codemode',timestamp:12,isError:false,content:[],details:{calls:[{id:'a',name:'synthetic_tool',args:{},status:'ok'}]}}]}` даёт nested:null. Эквивалент typed nestedCalls с complete:true даёт present:true,count:1.

**Достигнуто, когда:** exact recognized arrays прочитаны как metadata only, статус/coverage указаны, unknown completeness не превращается в false claim; 21921=253 (250 ok/3 error) и 27951=20 observed items, без raw args/subject/error/results. Не считать произвольный details.calls форматом codemode; при обеих формах dedupe по проверяемому id или marked ambiguous, preserve incomplete/empty/malformed distinctions. Прямой вызов и скриптовые subprocesses остаются разными метриками.

## P1. Pi Durable Audit — полное bounded чтение разрешённой выборки

**Факт:** 29 scoped тредов 13 207 entries, экспорт 8957; 4250 missing, 9 limits entries, 9 tasks, 1 phases. Родитель 500/3426 (до entry1334; нужная работа от21851), ведущий Audit 500/1181, 44 500/505 потерял финальный `vision show` и второй ответ, даже при полном source. Native reader ascending 50/page обрывается на первых 500, нет continuation/window. Ограничения документированы; проблема в невозможности полного настоящего аудита, не в наличии safety bounds. Durable tasks — записи runtime scheduler, не Arc Loop задачи.

**Достигнуто, когда:** явные безопасные source ranges / paging, все 13207 entries и допустимые scoped runtime task/phase rows достижимы с проверкой coverage (или точное missing count/reason), стабильные source IDs, воспроизводимость повторного чтения; без дублей/разрывов пары вызов→ответ на границе окна, без двойного подсчёта usage и task ledger, без чтения неразрешённых тредов и изменений worker. Первые/последние позиции и continuation подтверждены, данные приватны, не требуют новых ручных событий от работающего агента. Не просто поднять лимит до произвольного большого значения.

## P1. Разделить фазы input→final, реальную задачу и native Arc/Run

**Факт:** leader 44497 64 input, cap32 и 32 no-final-stop-before-next-input; lead49 первые семь фаз обрываются, восьмая только последние 235 s при полном task ~76:47. Известно нативное `data.author.kind`: 44 27081,27541,27903 и 49 26767,27909 = subagent outcome, а не новые поручения. Системы из нескольких арок ведутся одним тредом.

**Достигнуто, когда:** Pi Durable producer различает input origin, безопасную задачно-родственную lineage и границы, не экспортируя body/авторовские private messages. Исходная метрика input-to-final доступна отдельно. Arc Loop consumer связывает арку/Run с проверяемыми source addresses, допускает unknown when unresolved; фазы A/B 30394…30845 и 30397…30714 сохранены 606022/264164ms, 85/46 pairs; subagent outcome не автоматически новая бизнес-фаза; поздняя приёмка и timestamp последнего model stop+duration сохранены. Не сравнивать разные review scopes причинно.

## P1. Arc Loop Audit — сравнительный вид, пригодный для решения

**Факт:** 21 принятый тред + default frozen = 30 columns, 12319 rows, 259113 cells, 245972 null/94,93%, 14 072 153 bytes Markdown. Строки: 46 frozen mechanism, 5747 metric (thread/phase prefix), 6382 tasks,123 phases,21 ledger. Это не ошибка неизменяемой истории; cross product технически создаёт огромную разреженную карту. 48 alone 1,858,225 bytes.

**Достигнуто, когда:** default компактно сопоставляет одинаковую метрику/единицу/роль/окно/типы задач и показывает coverage; каждый первичный non-null факт и отрицательный результат достижим drill-down с exact ID, без раздувания всего произведения. 29 реальных документов, report render и независимый читатель могут ответить на исходные шесть вопросов [нативной исследовательской арки](../audit-method-arc/questions.md) (reader clarity отдельно от inventory coverage). Никакого композитного балла или подмены unknown нулём. Исправить frozen statements отдельной явной версией/ссылкой: (1) A/B 48 одна и та же задача, tool availability различалась; (2) независимый reader6/6 vs native first candidate2/6, не смешивать. См. [проверенный отрицательный результат](../audit-method-arc/first-candidate-check.md) и [48](../arc-48-session-comparative-audit.md). Не изменять исходный assessment.

## P1. Arc Loop Audit — семантический аудит использования харнесса, а не только счётчики

**Факт:** все новые автоматические траектории intentionally omit args/results/raw body. ATIF сам не может восстановить 399 explicit callsites 48, 32 capability rows, 0/2 publication-before-handoff или две реальные ISC confirmations; 44 151 execution и 262 отдельно подтверждённых acceptance-script children; 49 143 explicit event. Реальная опасность ложных срабатываний: строки `tools call audit-atif` встречаются в source write 50180/50190 и handoff prose 50408, не равны выполненным командам. `details.calls` добавляет observable structure, но не распознаёт бизнес-смысл. Связанные native Run addresses, manifests, versions и signals/actions дают разные основания.

**Достигнуто, когда:** использовать отдельную локальную scoped semantic projection из исходных matched tool call/result и native records (или более узкий safe metadata contract), не raw args/results в ATIF, не общий collector/manual logging. На реальном 44/49/48 и двух новых разработках определить **доступность**, **обнаружение**, **реальный вызов**, **полученный сигнал**, **последующее действие**, **доказанный результат**, **неиспользование/unknown**, **manual work**. Distinguish shipped/default/config/active/executable; restore CONTRACT_UNAVAILABLE 30023→30025 / recovery 30031→30033; retain 89/89 44 and 63/63 49 source pairs, 399 explicit 48 callsites with known exclusions. Source-only/handoff controls not executable. Independent reader passes useful questions and independent source spotcheck verifies completeness; no causal claim unless comparable controlled evidence.

## Процесс разработки, не автоматические дефекты продукта

- Arc Loop Audit 1/2 assignments after start, address missing; Arc3 run1 addressed timely, separate run2 not proven; Arc4 0.3.1 tag before review, no assessment; Arc6 corrected. Pi Durable final patch plan after fix before review. Эти ограничения остаются видимы, не объявляем новый mandatory release gate.
- Parent independent real samples caught portability/privacy issues not found by prior synthetic reviews. Для следующих арок нужна representative long-source end-to-end проверка, сохраняющая negative result; обычные статусы и native Vision closure не менять без grounds.
- Два явных бага (nullable privacy and codemode extraction) и четыре свойства полноты/пользы выделены отдельно; можно исправлять независимыми исполнителями без параллельной правки одного модуля и затем повторить общий frozen audit.
