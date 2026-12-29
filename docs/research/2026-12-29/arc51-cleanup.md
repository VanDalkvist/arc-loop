# Арка 54: вычистка остатков миграции 51 — карта до/после и обоснование

29 декабря 2026 · база миграции 51 — 383475b1c72c92a22b182875b4681fbc18794582 · исходное состояние проверки — 278e7a5799da68c048964b8ab0f82731437eb478 (v0.41.1) · установленный Effect 4.2.1 · Node v26.13.1. Арка 54 — самостоятельная уборочная проверка в границах миграции 51; записи arc-000051, Vision, история и теги не изменяются. Обещание 51, его reached и open-вывод по ISC-53 остаются как были.

## 1. Что было удалено/заменено ещё в 51 (383475b..278e7a5)

- Ручной декодер vision review decodeInput/text/optionalText и тип ReviewInput в src/modules/review/index.ts заменены одной Effect Schema src/modules/review/input.ts; в src/modules/cli/vision.ts ручной reviewShape заменён формой, выведенной из ReviewInputSchema (Schema.toJsonSchemaDocument + z.fromJSONSchema).
- JSON.parse + decode в projectTools.read (arc-loop.tools.json) и createArcResearch.readManifest (arc-loop.research.json) заменены на Schema.fromJsonString с существующими схемами и onExcessProperty: "error"; records.parse с DUPLICATE_KEY и канонические bytes не заменялись.
- В artifact-store.put ручной вложенный try/finally, ручной учёт errors/step и ручной link с EEXIST заменены жизненным циклом Effect.acquireUseRelease/Effect.gen/Effect.ensuring/Effect.runSyncExit/Exit/Cause; добавлены readback publication и AggregateError-диагностика для доменных требований.
- Исторические отчёты arc51-lifecycle.md и arc51-generation.md сохранены с пометками прежних условий; сравнительные A/B-реализации и демонстрационный тест Effect из постоянного набора удалены тогда же.
- В run/arc-outcome самописного генератора не было; существующие проверки оставлены без новой генерации/стенда.

## 2. Что оставалось на 278e7a5 и вычищено сейчас

| Остаток | Путь/живые ссылки | Действие сейчас |
| --- | --- | --- |
| Ручная проверка формата arcId вне Schema | src/modules/arc-research/index.ts: ManifestSchema.arcs был Schema.Record(Schema.String,...), ниже ручной цикл по Object.keys с regex; вызывающие readManifest -> forArc (src/modules/cli/arc.ts:143), тесты arc-research.test.ts | Формат ключа перенесён в ArcId = Schema.String.check(isPattern(/^arc-[0-9]{6}$/u)) и Schema.Record(ArcId,...); ручной цикл удалён; ошибка по-прежнему INVALID_PROJECT_RESEARCH_FILE |
| Мёртвая ветка Forbidden в разборе ошибки Schema | src/modules/review/input.ts errorDetailOf | Удалена; при decodeUnknownResult в схеме без encoding/transforms Forbidden недостижим (171 payload-проба), default возвращает undefined -> INVALID_REVIEW_INPUT; остальные ветки сохранены |
| Неиспользуемая аннотация-код INVALID_REVIEW_OUTPUT | src/modules/review/input.ts Schema.makeFilter(..., {message}) | Удалена; callback всегда возвращает строку или undefined, код нигде не наблюдался |
| Лишний экспорт типа ReviewInput | src/modules/review/input.ts | export снят; тип используется только как возврат decodeReviewInput в этом же файле |
| Шесть стрелок-обёрток вокруг node:fs | src/modules/artifact-store/index.ts nodeFs | Заменены shorthand-ссылками на импортированные функции node:fs; StoreFs оставлен как узкий тестовый порт для шести операций put; вызов только openStore(base, fs=nodeFs) |
| Ручное ветвление по reason._tag для Cause | src/modules/artifact-store/index.ts put: exit.cause.reasons.map | Заменено на Cause.isFailReason/Cause.isDieReason из установленного Effect 4.2.1; вызов один в put; поведение и порядок причин идентичны |
| Шесть стрелок в тестовом injected() | src/modules/artifact-store/artifact-store.test.ts | Заменены ссылками nodeFs.openSync и т.д.; сценарии, ассерты и Fault-тип не менялись |
| Дубль ссылок на arc51-отчёты в индексе | docs/research/README.md (два набора ссылок в разделе arc-000051) | Один набор оставлен; дубль удалён; ссылка на arc51-learning-audit.md из 41e035d сохранена |
| Расхождение числа MCP-проб в документации | docs/research/2026-12-29/arc51-implementation.md говорил 4/4, CHANGELOG 14/14 | Уточнено: 4/4 в авторской пробе и 14/14 в расширенной независимой пробе ревьюера; это разные объёмы, не противоречие |

## 3. Что осталось и почему (не остатки)

- src/modules/review/index.ts — доменная логика review/compare/reassessment (conditionOf, semanticOf, summaryOf, verifyRecord, review, reassessment); от старого декодера ничего не осталось; вызов decodeReviewInput в review() — единственная точка. Причина: продуктовые проверки и стабильные доменные коды.
- src/modules/review/input.ts — ReviewInputSchema, reviewText/reviewPattern, аннотации и errorDetailOf — нужная гарантия стабильных кодов и строгой формы. Два разных кода visionCriterionId (пустое значение -> INVALID_REVIEW_VISIONCRITERIONID, формат -> INVALID_REVIEW_VISION_CRITERION) сохранены намеренно; объединение изменило бы наблюдаемые коды. Второго списка полей нет: коды берутся из аннотаций той же схемы.
- src/modules/cli/vision.ts — форма reviewShape выводится из ReviewInputSchema; повторное применение decodeReviewInput в ядре — это транспорт (Incur/Zod) + домен с одной схемой, не второй список. as z.infer унаследован от parse(unknown). Вызов createVisionCommands.vision.review.
- src/modules/project-tools/index.ts — Schema.fromJsonString для конфигурации; ручной цикл после decode проверяет доменные межстрочные инварианты (уникальность key(row)/активных id, reason только у archived), не форму полей; try нужен для маппинга ошибки в INVALID_PROJECT_TOOLS_FILE; decodeJsonObject относится к add(settings), вне 51. Разбор package.json/каталога провайдера (describe), mutate/save/lock и другие JSON.parse вне названных критериев 51 не переводились, чтобы не делать массовую чистку вне области; их вызывающие — describe, checked, add/mutate.
- src/modules/arc-research/index.ts — resolveReference/fileReference (containment, file/decision/lesson разрешение) — доменная логика вне валидации формы; чтение только read-only.
- src/modules/artifact-store/index.ts — StoreFs (узкий порт тестового шва, не экспортируется), attempt (Effect.try с catch identity, иначе Errno превращается в UnknownError без code), publication (readback фактического состояния), putFailure (AggregateError с cause/code/publication), readback-ветка other/unknown достижима, но не инжектируется — это признанное ограничение, новый стенд ради неё не нужен. directory/optional/ids/publishedIds/reserve используют ручные try/catch, но это не put и миграцией 51 не менялись. Вызывающие: history/index.ts:163 (Store), inquiry/evidence.test.ts (конкуренция), artifact-store.test.ts.
- src/modules/artifact-store/artifact-store.test.ts (+221 строка) — 3 продуктовых теста: контракт put/Store (канонические bytes, права 0o400/0o700, повтор/конфликт/invalid до FS), 9 отказов (acquisition, write, fsync, close, link, link-ambiguous, unlink, write+close, link+unlink) с первичной причиной/вторичными/readback/однократностью очистки, CLI EACCES/publication=absent. Сценарии различаются по точкам отказа; A/B-копий и демо Effect нет; конкурентные межпроцессные проверки не дублируются (inquiry/evidence.test.ts).
- src/modules/review/review-input.test.ts (+48) — компактная матрица 20 payload стабильных кодов/accept для ISC-1; в review-journey.test.ts кодов INVALID_REVIEW_* нет, дубля нет.
- src/modules/project-tools/project-tools.test.ts (+23) и src/modules/arc-research/arc-research.test.ts (+15) — last-wins повторяющихся ключей и неизменность/каноническая перезапись без дублей; прежние тесты этого не проверяли.
- src/modules/history/index.ts:811-828 (permissive JSON.parse снимков) — вне границ 51 по исследованию 12-28; не трогалось.
- Исторические отчёты arc51-lifecycle.md/arc51-generation.md и docs/research/2026-12-28/effect-beyond-errors.md остаются историей с датами; активные инструкции (src/skills/arc-loop/SKILL.md, README) старого поведения не обещают; arc51-learning-audit.md создан другим коммитом 41e035d и не мой.

## 4. Раздельный diff и объяснение строк (383475b..итог)

Production без тестов (6 файлов): +213 / -115 (net +98) против +221 / -110 (net +111) на 278e7a5; уборочный diff 278e7a5..4fed51d: -13 строк net в production (artifact-store -9, arc-research -3, review/input -1) и 0 net-строк tests (в artifact-store.test.ts заменены 6 стрелок, +6/-6). В диапазоне 278e7a5..4fed51d есть отдельные коммиты других владельцев: 41e035d (docs/research/2026-12-29/arc51-learning-audit.md), f73ec0c (записи arc-000054), 96645d5 (корневой arc-loop.tools.json — конфигурация харнесса arc-harness-high, вне границ 51) и 069691e (обновление ROADMAP); они не входят в уборочный diff arc-000054 и не меняют src модулей 51.
- src/modules/review/input.ts: 93 добавленных строк — схема, фильтр пяти исходов, преобразование SchemaIssue в прежние коды; удалено 0; в уборке +2/-3 (net -1): удалены мёртвая Forbidden-ветка, неиспользуемая аннотация INVALID_REVIEW_OUTPUT и export типа.
- src/modules/review/index.ts: +3/-72 — удалён ручной декодер и типы; осталась доменная логика.
- src/modules/cli/vision.ts: +3/-13 — ручной reviewShape заменён выводом из схемы (3 строки).
- src/modules/arc-research/index.ts: +4/-8 — fromJsonString + ArcId в Schema.Record вместо ручного цикла.
- src/modules/project-tools/index.ts: +2/-2 — только fromJsonString, без роста.
- src/modules/artifact-store/index.ts: +108/-20 (было +117/-20) — Effect-lifecycle, readback publication, диагностика и тестовый порт; в уборке удалены 6 стрелок nodeFs, ручное Cause-ветвление заменено Cause helpers.

Tests (4 файла): +307 / -0 — artifact-store.test.ts 221, review-input.test.ts 48, project-tools.test.ts 23, arc-research.test.ts 15; новых зависимостей, тестового стенда или сравнительных прогонов нет.

## 5. Независимое ревью и негативы

- Новые независимые read-only ревьюеры: arc51-cleanup-schema (review, CLI/MCP, configs, потребители, инструкции) и arc51-cleanup-store (artifact-store, ресурсы, тесты). Назначения опубликованы в Git (cf5a631) до отправки; исходная ревизия 278e7a5 проверена отдельно от автора; результаты обоих сохранены в arc-000054 run-000001/run-000002 (включая FAIL/INCONCLUSIVE и негативы).
- Исходное ревью schema нашло F1-F6 (ручной arcId цикл, мёртвая Forbidden-ветка, неиспользуемая аннотация, лишний export, дубль ссылок README, расхождение 4/4 vs 14/14); исходное ревью store нашло S1-S3 (nodeFs стрелки, ручное Cause-ветвление, стрелки в injected) и подтвердило остальные добавления как нужные гарантии. Все найденное исправлено в этом кандидате; изменённый путь возвращён обоим ревьюерам на проверку (см. arc-000054 run-000003/000004+).
- Негативы среды/исходного состояния: полный npm test в общем checkout при параллельном ревью/сдвиге HEAD давал единичные 60-секундные таймауты и один ложный HISTORICAL у transport (из-за смены HEAD); изолированные прогоны и одиночный полный прогон на итоговом кандидате — 140/140 pass. Состояния publication other/unknown не инжектировались; на отказе unlink .tmp остаётся (очистка один раз); явный JS undefined в необязательном поле review Schema отвергается (в JSON/CLI/MCP не представим). Старые arc-000051 записи, Vision, теги и тег v0.41.1 не перемещались.

## 6. Свежие проверки на итоговом кандидате

- npx tsc --noEmit — чисто.
- npx tsc --noEmit --noUnusedLocals --noUnusedParameters — в затронутых файлах мёртвых импортов/локальных нет (остаётся прежний projectDir в arc-research fileReference вне 51).
- node --test review-input.test.ts arc-research.test.ts artifact-store.test.ts project-tools.test.ts — 13/13 pass.
- npm test одиночно — 140/140 pass.
- Свежие пробы на итоговом кандидате: decodeReviewInput 32/32 совпали с базой 383475b по accept/code/message; MCP invalid 4/4 побайтно совпали с 383475b; 26 недопустимых CLI payload совпали с базой (валидные формы в текущем репозитории теперь идут дальше из-за появившейся оценки arc-000051, их покрывают существующие review-journey/CLI тесты); шесть доменных отказов review получены как прежде.
