# Арка 51, ISC-5: жизненный цикл `artifact-store.put` на Effect

> **Исторический отчёт (прежние условия).** Составлен при прежнем плане loop-000001/turn-000002 и Vision 45, до Vision 46 decision 60 и действующего плана loop-000002/turn-000001. Проведённые здесь A/B/C сопоставления и инъекции — исторические пробы под прежними условиями; они не являются измерениями по действующему плану и не переиспользуются как свежая приёмка. Действующая проверка — обычные продуктовые тесты artifact-store.put на текущей ревизии; сравнительные реализации в постоянный набор не входят.

29 декабря 2026 · рабочий checkout `/Users/vanya/Projects/arc-loop`, ветка `main`, HEAD `35dd676` (без коммита и push: изменения в рабочем дереве, коммиты делает ведущий) · Arc Loop 0.40.1 · установленный Effect **4.2.1** (`node_modules/effect/package.json`) · Node **v26.13.1**. Прочитаны: `/Users/vanya/Projects/AGENTS.md`, проектный `AGENTS.md`, `docs/research/2026-12-29/arc51-effect-scope-addendum.md`, `docs/research/2026-12-29/effect-capability-arcs.md` (раздел B), `.arc-loop/arcs/arc-000051/arc.json` (ISC-5), `.arc-loop/arcs/arc-000051/loops/loop-000001/turns/turn-000002/plan.json` (check-0005), `src/modules/artifact-store/index.ts` (HEAD `6276d3f`), `src/modules/failure/index.ts`, `src/modules/cli/operation.ts`, `node_modules/incur/dist/Errors.js`, API `Effect.acquireUseRelease`, `Effect.ensuring`, `Effect.try`, `Effect.runSyncExit`, `Cause` из установленного 4.2.1. Владелец уточнил правило выбора (Vision 45, decision 59; turn-000002): при равных гарантиях и сопоставимой сложности предпочесть Effect, если он берёт на себя поддерживаемую вручную логику жизненного цикла; отдельное ускорение или сокращение строк не требуется, а самостоятельный контрпример против Effect не найден.

## Выбранный вариант и что изменилось

Выбран **вариант C**: Effect (`Effect.acquireUseRelease` + `Effect.gen` + `Effect.ensuring` + `Effect.runSyncExit` + `Exit`/`Cause`) на локальной синхронной границе `put`. Публичный sync `Store` (`openStore(base)` и методы `read/put/optional/ids/publishedIds/restrict/reserve`) не изменён: второй необязательный параметр `openStore(base, fs = nodeFs)` — только тестовый шов для шести fs-операций `put`, по умолчанию `node:fs`; глобальный Effect Runtime/Layer не добавлен, `package.json` и зависимости не тронуты. Канонические bytes, `openSync(temp, "wx", 0o400)`, `fsync`, no-replace `linkSync`, `EEXIST -> read/compare -> CONFLICT`, права/режим и наблюдаемые коды сохранены.

- **Исчезло из поддерживаемого проектом кода:** вложенный ручной bracket `try { try { write+fsync } finally { close } ... } finally { unlink }` и ручной учёт причин (`errors`/`step`/`if (errors.length === 0)`): порядок «close после write/fsync», «link не выполняется после отказа write/fsync/close», `unlink` ровно один раз после успешного acquisition и накопление отказов в порядке возникновения теперь задаются `Effect.acquireUseRelease`/`Effect.ensuring`/`Effect.gen` и `Cause.reasons`. Первичная причина больше не перекрывается ошибкой `close`/`unlink`.
- **Осталось за проектом (доменный протокол):** эксклюзивное создание `wx`/`0o400`, запись+`fsync`, закрытие до `link`, no-replace `linkSync`, `EEXIST -> read/compare -> CONFLICT`, канонические bytes, **readback фактической публикации** (`publication`: `published`/`other`/`absent`/`unknown`), стабильные коды и их транспорт (`putFailure`: `AggregateError`, `errors[0]` — первичная причина, `errors.slice(1)` — вторичные, `cause` и `code` первичной причины сохранены для `failureCode`/IncurError, сообщение показывает `secondary: ...; publication=...`). Мосты к существующему sync-throw контракту: `attempt = Effect.try({ try, catch: identity })` и преобразование `Cause.reasons` (`Fail.error`/`Die.defect`) в `AggregateError`.

Файлы: изменён `src/modules/artifact-store/index.ts` (`+117/-20`, 153→250 строк; рост не заявляется как выигрыш), созданы `src/modules/artifact-store/artifact-store.test.ts` (5 тестов, включая эталонные копии A и B только для различающего сопоставления и негативный контроль Effect.try) и этот отчёт. Другие файлы не менялись.

## A/B/C на заранее определённых отказах (свежий `node --test`, `t.diagnostic`)

A — дословный `put` из HEAD `6276d3f` с подставленным портом; B — исправленный native bracket с `AggregateError` (тот же `putFailure`/readback, ручной `errors`/`step`); C — реальный `openStore(root, port.fs).put`. Одинаковые инъекции (реальный `node:fs` под обёрткой; `after` = операция выполнена и затем сообщён EIO/EBUSY):

| Сценарий | A исходный путь | B native bracket | C Effect (реализация) |
| --- | --- | --- | --- |
| normal | returned, publication↓, actualPublished=true, unlink=1 | то же | то же |
| write+close (close после реального close) | threw **EBUSY** (первичный write EIO потерян), errors=0, publication=none | threw **EIO**, errors=[write,close], publication=absent | то же |
| link-ambiguous (link создан, затем EIO) | threw EIO, publication=none, actualPublished=true | threw EIO, errors=[link], publication=**published** | то же |
| unlink после успешного link | threw EBUSY, publication=none, actualPublished=true | threw EBUSY, errors=[unlink], publication=**published** | то же |
| link+unlink | threw **EBUSY** (первичный link EIO потерян), errors=0 | threw **EIO**, errors=[link,unlink], publication=absent | то же |

B и C совпали по всем наблюдаемым полям (`outcome`, `code`, число причин, `publication`, `unlink`, фактическая публикация) на каждом сценарии; A на write+close и link+unlink маскирует первичную причину вторичной и нигде не сообщает факт публикации после ошибки. C выбран потому, что при равных с B гарантиях и диагностике он снимает ручное сопровождение порядка финализаторов/кратности очистки/накопления причин (check-0005 turn-000002); B остаётся в тесте как эталон сравнения, не в продукте.

## Инъекции на выбранной реализации (14 сценариев, свежий тест)

Все проходят через `openStore(root, injected(faults).fs).put(...)`; ожидания и проверки: `AggregateError` с `errors` в порядке `[primary, ...secondary]`, `cause === errors[0]`, `code === code(primary)`, `publication` совпадает с независимым readback, в сообщении есть `secondary` и `publication=...`, `close` ровно 1 раз при успешном acquisition, `write` 1 раз, `fsync` только после успешного write, `link` только после успешных write/fsync/close, `unlink` ровно 1 раз после acquisition (0 при отказе acquisition), число оставшихся `.tmp` и содержимое файла соответствуют фактам.

Сценарии (все зелёные): acquisition (open EACCES → publication=absent, unlink=0), write, fsync, close (после реального close), link, link-ambiguous (published), unlink (published, 1 временный файл остаётся), write+close, fsync+close, write+close+unlink (3 причины по порядку), link+unlink, link-ambiguous+unlink (published при primary link EIO + secondary unlink EBUSY), close+unlink, repeat-cleanup (существующий тот же inode, EEXIST, unlink EBUSY → publication=published, inode не изменён).

Позитивы и политика доступа (свежий тест): канонические bytes файла, режим файла `0o400`, режим `.arc-loop` `0o700`, запись в файл запрещена (`accessSync W_OK` → EACCES, не-root), точный повтор возвращает ту же запись и тот же inode, другие bytes → `CONFLICT` без изменения bytes/inode, лишних `.tmp` нет, `read/optional/ids/publishedIds/restrict/reserve` работают, недопустимая запись отклоняется `INVALID_ARC` до создания `.arc-loop` и без вызовов порта. Конкурентные процессы и исключительность переиспользованы из существующих проверок (не дублировались): `node --test src/modules/inquiry/evidence.test.ts` — «two processes cannot overwrite the same new identity» (разные bytes: один успех, второй `CONFLICT`; одинаковые bytes: оба успеха) и «conflicting concurrent returns cannot mix observations with a different result» (`CONFLICT` через процесс).

Наблюдаемые transport/domain коды: `CONFLICT` остаётся `DomainFailure` (существующие тесты); ошибки fs-шагов дают код первичной причины (`EIO`/`EBUSY`/`EACCES`) через `failureCode`, а не `INVALID_INPUT`. Реальный CLI-сценарий (свежий тест): после успешного `arc create` каталог `.arc-loop` делается `0o500`, второй `arc create` возвращает exit 2, JSON `code: "EACCES"` и сообщение с `publication=absent`.

## Свежие команды и результаты

- `npx tsc --noEmit` — без ошибок.
- `node --test src/modules/artifact-store/artifact-store.test.ts` — 5/5 pass (позитивы; 14 инъекций выбранной реализации; A/B/C; негативный контроль Effect.try; CLI EACCES+publication).
- `node --test src/modules/inquiry/evidence.test.ts src/modules/failure/failure.test.ts` — 7/7 pass (включая две конкурентные проверки store выше).
- `node --test src/modules/cli/transport.test.ts` — 1/1 pass (17.4 s, CLI/MCP с тем же Store).
- Полный `npm test` не запускался (по поручению — его прогонит ведущий); коммит/push не делались.

## Негативные факты и ограничения

- `Effect.try(thunk)` без явного `catch` в 4.2.1 оборачивает брошенную Errno-ошибку в `Cause.UnknownError` (`wrapped.cause === original`, `wrapped.code === undefined`) — свежий тест; поэтому `attempt` задаёт `catch: identity`, иначе транспортный код был бы потерян.
- `Effect.ensuring` принимает финализатор только с `never` в error-канале; падение `closeSync` идёт как `Die`/defect, и в свежей пробе при отказе close предшествующий `Fail` также появляется в `Cause.reasons` как `Die`. Идентичность и порядок причин сохранены (проверено тестами), преобразование читает и `Fail.error`, и `Die.defect`; различие Fail/Die наружу не выставляется.
- Readback при ошибке — доменная ручная операция (`read()`), она не заменена Effect; её состояния `other`/`unknown` инъекциями не покрыты (проверены только `absent`/`published`), а сама readback не инжектируется.
- Если падает сам `unlink`, временный `.tmp` остаётся на диске (повторной попытки нет — очистка выполняется один раз); это видно как `publication=published` при primary=unlink.
- Шов `StoreFs` покрывает только шесть операций `put`; readback/read/ids идут через реальный `node:fs`. Новых зависимостей, глобального Runtime/Layer и обязательных шагов для агента нет.
- Цепочка cleanup не ослаблена: отказ `unlink` не скрывается, если публикация уже произошла, а ошибка после публикации сообщает `publication=published` вместе с первичной причиной; откат не имитируется.
