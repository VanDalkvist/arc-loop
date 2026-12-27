# Effect за пределами ошибок: какие самописные механизмы входа ещё можно убрать

28 декабря 2026 · снимок main [a681e32](https://github.com/VanDalkvist/arc-loop/tree/a681e32a70c0be83ac244d89035cfbc52aeffa40) (Arc Loop 0.39.0) · установленный **Effect 4.2.1** ([package.json](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/package.json#L19-L28), Node v26.13.1) · [проверяемая арка 51](../../../.arc-loop/arcs/arc-000051/arc.json) · [пробный скрипт](effect-beyond-errors-probe.mjs) и [его JSON](effect-beyond-errors-probe.json)

Продолжение [карты Effect до своего кода](../2026-12-26/effect-before-custom.md), [разбора возможностей 4.2.1](../2026-12-26/effect-and-arc-loop.md) и [окупаемости 47-й](arc47-effect-roi.md). Пока шло это исследование, на main уже опубликован [обзор следующих возможностей Effect](arc-loop-effect-opportunities.md) (12ec977) про Scope/Cause, Arbitrary, Cache и аналитику; этот файл его не повторяет, а проверяет конкретные самописные механизмы входа и данных текущего среза и открывает одну новую арку.

## Короткий ответ

**Сильнейшая оставшаяся прибыль вне обработки ошибок — не новый Runtime и не максимум импортов, а Effect Schema как единственный владелец формы на ручных границах входа.** В текущем ядре это прежде всего `vision review`: его вход до сих пор разбирается ручным `decodeInput` на 52 строка [review/index.ts:69–120](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/review/index.ts#L69-L120), хотя соседний `vision change` уже использует Effect Schema и выводит из неё транспортную форму ([change.ts](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/vision/change.ts#L19-L24), [cli/vision.ts:12–21](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/cli/vision.ts#L12-L21)). Рядом — две ручные обёртки `JSON.parse` + Schema-decode для `arc-loop.tools.json` и `arc-loop.research.json`.

Почти все остальные «велосипеды» при проверке на установленной 4.2.1 оказались **не заменяемыми** без потери гарантии или цены, которую нельзя оправдать: канонический JSON не сортирует ключи, Effect-парсеры JSON принимают дубли ключей, импортёр JSON Schema снисходителен к некорректным документам, `Path.resolveWithin` не следит за symlink, `Cache` кэширует ошибки и требует Runtime, а `SemVer`, `Path`, `Jsonc`, `FileSystem`, `Crypto.Digest` в 4.2.1 помечены `@stability unstable`. Это отрицательные результаты с пробами, а не список «почему не надо».

| Приоритет | Что | Проба на 4.2.1 | Решение |
| --- | --- | --- | --- |
| **1. Арка 51** | `vision review` input → `Schema.Union`/`Struct`, удалить ручной `decodeInput`; `project-tools.read` и `arc-research.readManifest` → `Schema.fromJsonString` | 20/20 входов совпали по accept/reject с ручным декодером; производная Zod-форма из `toJsonSchemaDocument` работает; `fromJsonString` сохраняет строгий отказ и last-wins дублей | **Брать в арку 51**: stable API, без Runtime, видна удалённая ручная работа |
| 2 | `PackageVersion` regex → `SemVer.parse` | 7 заведомо невалидных SemVer (`01.2.3`, `1.2.3-01`, `1.2.3-..`, …) проходят текущий regex и отвергаются `SemVer` | **Отложить**: реальный пробел, но `SemVer` в 4.2.1 `unstable`; правило карты запрещает unstable API в ядре |
| 3 | `project-tools.canonical` → общий `records.bytes` | `Schema.toCodecJson` не сортирует ключи; `bytes` сортирует | **Не Effect**: внутренний дубль 3 строк можно убрать отдельно, но только не через Schema stringify |
| Отказ | `records.parse` → `Schema.fromJsonString`/`Jsonc` | `{"a":1,"a":2}` → оба парсера Effect дают `{a:2}`, текущий `records.parse` — `DUPLICATE_KEY` | **Оставить** `jsonc-parser` visit; дубликаты — часть канонического протокола |
| Отказ | `tool-sdk/input-schema` → нативный `JsonSchema`/`SchemaRepresentation` | нативный импортёр принял `xCustom`, `format`, `additionalProperties:"no"`, `type:"funky"` (скомпилировал в Any); портативный профиль отверг все | **Оставить** портативный профиль; импортёр не валидатор документа |
| Отказ | realpath-конtainment путей → `Path.resolveWithin` | symlink внутри root ведёт наружу: `resolveWithin` вернул `Some`, `realpath` — снаружи; в документации «lexical, does not follow symlinks» | **Оставить** `realpathSync`-проверки; `Path` ещё и unstable |
| Отказ | `contractModules` Map → `Cache` | два `Cache.get` после ошибки дали 1 lookup: ошибки кэшируются; `Cache` — Effect-сервис, текущий кэш синхронный | **Оставить** Map; `Cache` изменил бы семантику ошибок и потребовал Runtime |
| Отказ | `artifact-store.put` / lock → `Scope`/`FileSystem` | `FileSystem` тоже unstable и effectful; `Scope` не даёт crash-durability, no-replace link и межпроцессную блокировку | **Оставить** протокол хранения; см. также §1 [обзора возможностей](arc-loop-effect-opportunities.md) |

## 1. Версия и первичные источники

- Установлено: `package.json` → `"effect": "4.2.1"` ([строка 21](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/package.json#L21)), `node_modules/effect/package.json` → `4.2.1`; Node v26.13.1. В `package-lock.json` закреплён тот же пакет; новых пакетов не устанавливалось.
- Точный релиз: тег [`effect@4.2.1`](https://github.com/Effect-TS/effect/releases/tag/effect%404.2.1) = коммит [`97bb35b0d030a3423dd7ddb3517adfe7a1e4592b`](https://github.com/Effect-TS/effect/tree/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b) (2026-12-06).
- Актуальный GitHub main на 2026-12-27: коммит [`7c014315`](https://github.com/Effect-TS/effect/commit/7c0143158d8ec06cb5bd4b5cc354a71400a803a8), `packages/effect/package.json` = **4.2.2** ([тег `effect@4.2.2`](https://github.com/Effect-TS/effect/releases/tag/effect%404.2.2) = `41ae3ce`). Между тегом 4.2.1 и main: `Path.ts`, `FileSystem.ts`, `SemVer.ts`, `crypto/Digest.ts` побайтно те же; `encoding/Jsonc.ts` получил `allowTrailingComma`, но по-прежнему принимает duplicate keys; `Cache.ts` исправил refresh/invalidation; `Schema.ts` переработан внутри без изменения используемых ниже API. Выводы проверены на установленной 4.2.1; при обновлении до 4.2.2+ перепроверить стабильность и поведение.
- Официальные материалы (через Exa MCP, как ориентир; поведение подтверждено установленным пакетом и исходником тега): [Schema to JSON Schema](https://effect.website/docs/v4/schema/json-schema), [Schema getting started](https://effect.website/docs/v4/schema/getting-started), [API Schema](https://effect.website/docs/v4/api/effect/Schema), [API JsonSchema](https://effect.website/docs/v4/api/effect/JsonSchema), [API Path](https://effect.website/docs/v4/api/effect/Path), [API SemVer](https://effect.website/docs/v4/api/effect/SemVer), [Cache guide](https://effect.website/docs/v4/caching/cache), [API Cache](https://effect.website/docs/v4/api/effect/Cache), [API FileSystem](https://effect.website/docs/v4/api/effect/FileSystem). Рецепты v3 не использовались.
- Все пробы — [effect-beyond-errors-probe.mjs](effect-beyond-errors-probe.mjs), вывод — [effect-beyond-errors-probe.json](effect-beyond-errors-probe.json); запуск из корня среза: `node docs/research/2026-12-28/effect-beyond-errors-probe.mjs`. Пробы изолированы: временный каталог создаётся и удаляется, записи `.arc-loop` не меняются, тестовый вызов `reviews.review` использует stub-зависимости и прерывается после проверки формы.

## 2. Главный кандидат: ручной вход `vision review`

### Что есть сейчас

- В [review/index.ts:18–29](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/review/index.ts#L18-L29) тип `ReviewInput`, в [55–60](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/review/index.ts#L55-L60) ручные `text`/`optionalText`, в [69–120](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/review/index.ts#L69-L120) ручной `decodeInput`: список разрешённых ключей, проверка типов, five outcomes, условные `only(...)`, `MISSING_REVIEW_*`, `UNEXPECTED_REVIEW_FIELD`, `UNKNOWN_REVIEW_FIELD`, `INVALID_REVIEW_*`.
- При этом [records/schema.ts](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/records/schema.ts) уже объявляет все хранимые записи через Effect Schema, а [vision/change.ts:19–24](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/vision/change.ts#L19-L24) и [cli/vision.ts:12–21](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/cli/vision.ts#L12-L21) показывают действующий образец: `changeSchema` → `toJsonSchemaDocument` → `z.fromJSONSchema`.
- Транспортная форма `vision review` в [cli/vision.ts:22–42](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/cli/vision.ts#L22-L42) описана отдельно вручную (`reviewShape`, `reviewCodec`). Это осознанная граница Incur/Zod; при переносе ядра на Schema её нельзя слепо заменить строгой union-схемой: текущие наблюдаемые коды различаются по слоям. Замер на текущем CLI: `confirm` без `verification` → `MISSING_REVIEW_VERIFICATION`, `revoke` с `question` → `UNEXPECTED_REVIEW_FIELD`, неверный ISC → `INVALID_REVIEW_VISION_CRITERION`, неверный sha → `INVALID_REVIEW_BASE_SHA256`; но лишнее поле верхнего уровня, `outcome: "maybe"`, пустой `reason` и отсутствие `base` транспорт отвергает раньше как `VALIDATION_ERROR`. Поэтому арка 51 требует сохранить наблюдаемые коды и не трогает Incur-транспорт ради метрики.

### Что даёт штатный аналог

Effect Schema 4.2.1 (стабильная, [Schema.ts](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Schema.ts)) уже умеет всё, что делает `decodeInput`: `Schema.Struct`, `Schema.Literal`, `Schema.Union`, `Schema.optionalKey`, `Schema.String.check(Schema.isPattern(...))`, `decodeUnknownResult(schema, { onExcessProperty: "error" })`. Условные поля outcomes выражаются union из пяти ветвей; `confirm` требует `verification`, `open` — `missing`+`continuation`, `authority` — `question`, а `revoke`/`retain` запрещают лишние поля через `onExcessProperty: "error"`. Это значение, а не Effect-программа: Runtime не нужен.

Прототип из пробы (полный текст в скрипте):

```ts
const Nonblank = S.String.check(S.isPattern(/\S/u));
const baseFields = {
  schemaVersion: S.optionalKey(S.Literal(1)),
  decisionId: S.optionalKey(S.String.check(S.isPattern(/^decision-[0-9]{6}$/u))),
  visionCriterionId: S.String.check(S.isPattern(/^ISC-[1-9][0-9]*$/u)),
  base: S.Struct({
    version: S.String.check(S.isPattern(/^vision-[0-9]{6}$/u)),
    sha256: S.String.check(S.isPattern(/^[a-f0-9]{64}$/u)),
  }),
  reason: Nonblank,
};
const ReviewInput = S.Union([
  S.Struct({ ...baseFields, outcome: S.Literal("confirm"), verification: Nonblank }),
  S.Struct({ ...baseFields, outcome: S.Literal("revoke") }),
  S.Struct({ ...baseFields, outcome: S.Literal("retain") }),
  S.Struct({ ...baseFields, outcome: S.Literal("open"), missing: Nonblank, continuation: Nonblank }),
  S.Struct({ ...baseFields, outcome: S.Literal("authority"), question: Nonblank }),
]);
const decodeReview = S.decodeUnknownResult(ReviewInput, { onExcessProperty: "error" });
```

До/после по существу:

| | Сейчас | После Effect Schema |
| --- | --- | --- |
| Форма | 3 ручных блока: тип + 12 ключей + switch outcomes | Одна `ReviewInput`-схема |
| Условные поля | `only(...)`, `switch`, 5 ручных if | 5 ветвей union, лишнее поле — `UnexpectedKey` |
| Проверка | `typeof`, regex, `Array.isArray` вручную | `Schema.decodeUnknownResult` |
| JSON Schema | Нет | `toJsonSchemaDocument` даёт root `anyOf` с ветвями outcomes |
| Что остаётся | — | Доменные проверки `review()`: PASS-факт, base/pin, архив, условие, идемпотентность |

### Проба и что она показала

На 20 входах (5 валидных и 15 невалидных: недостающие/лишние условные поля, лишние ключи top-level и base, неверные ISC/версия/sha/outcome/schemaVersion, не-объект, пустой reason, валидные schemaVersion/decisionId) текущий `decodeInput` и prototype Schema дали **одинаковое решение accept/reject 20/20**; производная через `Schema.toJsonSchemaDocument(...)` → `z.fromJSONSchema(...)` также приняла/отвергла те же 20 входов. `toJsonSchemaDocument` вернул root `anyOf` (не `oneOf`), поэтому транспортная форма остаётся совместимой с `z.fromJSONSchema`, но сообщения union длинные — это цена, а не бесплатный выигрыш.

Чего проба **не** доказывает: она не проверяет маппинг всех прежних кодов отказа из `SchemaIssue` и не измеряет время/размер после реальной реализации. Это задача плана и отдельной проверки арки 51. Скрытая цена: `SchemaError.issue` — дерево `Composite/Pointer/UnexpectedKey/MissingKey/InvalidType`, и чтобы сохранить 14 прежних кодов ядра, нужен адаптер или осознанное решение о нормализации; это должно быть названо в плане, а не выдано за бесплатное удаление строк.

### Что удаляется и что остаётся

- **Удаляется**: ручной `decodeInput` и его helper-ы ([review/index.ts:55–60,69–120](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/review/index.ts#L55-L120), ~58 физических строк); ручной список полей/форматов; при желании — рукописная Zod-форма транспорта, если политика кодов позволит вывести её из той же схемы (сейчас это меняет часть CLI-кодов на `VALIDATION_ERROR`; поэтому в арке 51 транспорт не обязателен к замене).
- **Остаётся домену**: все проверки после формы в [review/index.ts:463–520](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/review/index.ts#L463-L520): `STALE_ASSESSMENT_DECISION`, `VISION_BASE_MISMATCH`, `VISION_CRITERION_ARCHIVED`, `VISION_CRITERION_CHANGED`, `REVIEW_MISSING_POSITIVE_EVIDENCE`, `NO_EXISTING_CONFIRMATION`, `STALE_VISION_BASE`, детерминированный `reviewId`, идемпотентность повтора. Schema не может и не должна заменять cross-record проверки и `factsSha256`.

## 3. Вторая мелкая граница: JSON-файлы конфигурации

- [project-tools/index.ts:217–238](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/project-tools/index.ts#L217-L238): `JSON.parse(raw)` внутри `try`, затем `decodeConfig` — двумя отдельными шагами, хотя `ConfigSchema` уже Effect Schema ([строки 27–29, 47](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/project-tools/index.ts#L27-L47)). `Schema.fromJsonString(ConfigSchema)` + `onExcessProperty: "error"` объединяет parse и форму; `ENOENT` и `INVALID_PROJECT_TOOLS_FILE` сохраняются.
- [arc-research/index.ts:120–140](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/arc-research/index.ts#L120-L140): тот же двухшаговый разбор манифеста; `Schema.fromJsonString(ManifestSchema)` сохраняет `absent`, `ready` и `INVALID_PROJECT_RESEARCH_FILE`.
- Проба на `Schema.fromJsonString(Struct({a:Number,b:Struct({c:String})}))`: valid → Success; лишнее поле → `Expected no excess property`; битый JSON → `Expected a valid JSON string`; дубликаты `{"a":1,"a":2}` → Success `{a:2}` (как `JSON.parse`). Поэтому это допустимо только для конфигурационных файлов, **не** для `records.parse`: там дубликат — доменный отказ `DUPLICATE_KEY` ([records/index.ts:68–95](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/records/index.ts#L68-L95)). Экономия строк здесь мала (единицы), ценность — граница «JSON + форма» в одном кодеке без ручной склейки.

## 4. Ложнопохожие аналоги и отрицательные результаты

### 4.1. «Canonical JSON» Schema не канонизирует байты

`Schema.toCodecJson` называется canonical JSON codec, но сохраняет порядок ключей: `Schema.encodeSync(Schema.toCodecJson(Schema.Struct({b:Number,a:Number})))({b:1,a:2})` → `{"b":1,"a":2}`, а `Schema.Unknown` сохраняет порядок входа. `records.bytes` ([records/index.ts:38–55](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/records/index.ts#L38-L55)) сортирует ключи рекурсивно, поэтому `bytes({b:1,a:2}) === bytes({a:2,b:1})` и даёт одинаковый sha256. Это хешируемый протокол, а не деталь реализации: замена на `toCodecJson`/`JSON.stringify` сломала бы совместимость с записанной историей и каноническими проверками. `crypto/Digest` тоже не замена: в 4.2.1 это `unstable` Effect-сервис на WebCrypto, а `digest` используется синхронно в десятках чистых функций.

### 4.2. Дубликаты ключей: Effect их принимает

`Schema.UnknownFromJsonString` и `encoding/Jsonc.parse` на `{"a":1,"a":2}` возвращают успех `{a:2}`; в [Jsonc.ts:90](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/encoding/Jsonc.ts#L90) прямо написано «including duplicate keys», а сама стабильность `unstable`. Текущий `records.parse` через `jsonc-parser.visit` возвращает `DUPLICATE_KEY`. Заменить его нельзя; `Schema.fromJsonString` годится лишь для конфигов, где `JSON.parse` и так был last-wins.

### 4.3. Нативный импортёр JSON Schema не валидирует документ схемы

[tool-sdk/input-schema.ts:3–56](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/tool-sdk/input-schema.ts#L3-L56) проверяет сам документ `inputSchema` до подключения. Проба сравнила его с `JsonSchema.fromSchemaDraft2020_12` → `SchemaRepresentation.fromJsonSchemaDocument` → `Schema.make`:

| Документ схемы | Нативный импортёр | Портативный профиль |
| --- | --- | --- |
| `{type:"object", xCustom:true}` | принят, лишний ключ проигнорирован | отвергнут `INVALID_PROVIDER_INPUT_SCHEMA` |
| `properties.a.format:"email"` | принят, `format` не проверяется/игнорируется | отвергнут |
| `properties.a.type:"funky"` | принят; `{a:1}` проходит как Any | отвергнут |
| `additionalProperties:"no"` | принят, ограничение потеряно | отвергнут |
| `minProperties:2` | принят и даже проверяется | отвергнут (профиль сознательно уже) |
| `pattern:"("` | ошибка импорта | отвергнут |
| boolean schema `true` / `type:["object","null"]` | приняты | отвергнуты |

Это не недостаток библиотеки, а её контракт: импортёр предполагает корректный документ и не обещает отказ на неизвестных/неверных ключах. Портативный grammar и `compileToolInputSchema` остаются; они уже используют Effect Schema (`Schema.suspend`, `SchemaRepresentation`).

### 4.4. `Path.resolveWithin` — лексическая проверка, не sandbox

[Path.ts:51–55](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Path.ts#L51-L55) прямо говорит «lexical: does not follow symlinks», и весь модуль `unstable`. Проба: symlink `root/escape.txt` → внешний `outside.txt`; `resolveWithin(root, "escape.txt")` → `Some(.../root/escape.txt)`, а `realpathSync` → `.../outside.txt`. Текущие проверки [arc-research/index.ts:40–60](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/arc-research/index.ts#L40-L60), [evidence-delivery/index.ts:89–100](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/evidence-delivery/index.ts#L89-L100) и [project-tools `inside`](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/project-tools/index.ts#L90-L96) обязаны сохранить `realpathSync`/`lstatSync`; `Path` не может их заменить, а сервисный слой добавил бы Runtime без пользы.

### 4.5. `Cache` кэширует ошибки и требует Runtime

`Cache` стабилен, но его `lookup` — `Effect`, и он хранит `Exit` ([Cache.ts:335–343](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Cache.ts#L335-L343)). Проба: lookup всегда падает; два `Cache.get` дали 1 вызов lookup (оба `Failure`), тогда как текущий `contractModules` ([project-tools/index.ts:357–414](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/project-tools/index.ts#L357-L414)) синхронный, хранит только успешно загруженный модуль с sha256 и после ошибки пробует снова. `contract()` вызывается из синхронных `verify`/`deliver`; замена на `Cache` потребовала бы Effect Runtime или `runSync` и изменила бы семантику ошибок без наблюдаемого выигрыша. Аналогично `Effect.Semaphore` не заменяет межпроцессную блокировку [project-tools:255–269](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/project-tools/index.ts#L255-L269): она живёт в памяти процесса, а `openSync(lock, "wx")` — атомарная проверка между процессами.

### 4.6. `SemVer` — реальный пробел, отложенный по стабильности

[project-tools/index.ts:12](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/project-tools/index.ts#L12) проверяет версию пакета regex-ом. `SemVer.parse` из 4.2.1 отвергает 7 строк, которые regex пропускает: `01.2.3`, `1.2.3-01`, `1.2.3-..`, `1.2.3-.`, `1.2.3+.`, `1.2.3+..`, `1.2.3-a..b` (валидные `1.2.3`, `1.2.3-alpha.1`, `1.2.3+build.5`, `1.2.3+05`, `1.0.0-0A.is.legal` приняты обоими). Это настоящая дыра валидации, но [SemVer.ts:11](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/SemVer.ts#L11) помечен `@stability unstable`; правило [карты](../2026-12-26/effect-before-custom.md) не велит тащить unstable API в ядро. Фиксирую как узкий будущий кандидат после стабилизации `SemVer` (или отдельного решения владельца), не в арку 51. Внешний пакет `semver` уже используется только самостоятельным `release-evidence` ([remote.mjs](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/tools/release-evidence/remote.mjs)); тянуть его в ядро ради одной проверки не нужно.

### 4.7. Что ещё не заменяется

- **Хранилище и блокировки**: [artifact-store:56–84](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/artifact-store/index.ts#L56-L84) и [project-tools:240–269](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/project-tools/index.ts#L240-L269) делают temp-inode + fsync + no-replace hard link/lock; `FileSystem` в 4.2.1 `unstable` и эффектный, а `Scope` не даёт crash-durability, no-replace и межпроцессной взаимности. О сохранении всех причин отказа при cleanup см. [обзор возможностей](arc-loop-effect-opportunities.md) §1; это отдельный срез, не этот.
- **`history`**: [history/index.ts:571–582](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/history/index.ts#L571-L582) — две ручные группировки Map; [availabilityReport:811–860](https://github.com/VanDalkvist/arc-loop/blob/a681e32a70c0be83ac244d89035cfbc52aeffa40/src/modules/history/index.ts#L811-L860) намеренно терпимо читает исторические снимки и отдаёт частичные `null`/`unknown`. Строгая Schema здесь изменила бы семантику «неизвестно» на отказ; переписывать проекцию ради Schema нельзя. `Array.groupBy` и `Result` — возможные мелкие улучшения стиля, не отдельная арка.
- **Scope/Cause, Arbitrary, Cache/параллельность истории**: уже разобраны в [arc-loop-effect-opportunities.md](arc-loop-effect-opportunities.md) с пробами; здесь не дублируются. Для `vision review` ни Runtime, ни Layer/Context, ни CLI framework не нужны; Incur 0.12.1 и публичный SDK остаются как есть.

## 5. Проверочные границы и честные ограничения

- Пробы выполнены на Node v26.13.1 с установленным `effect@4.2.1`, без изменения продукта, версий, тегов, `dist`, `node_modules` и без установки новых навыков/пакетов. Предыдущие исследования 44/47/49 и [карта 26.12](../2026-12-26/effect-before-custom.md) прочитаны; новая арка не переписывает Vision и не начинает реализацию.
- 20-кейсовая матрица `vision review` проверяет решение accept/reject и совместимость производной Zod-формы; она **не** заменяет полный набор интеграционных CLI/MCP-проверок и не доказывает сохранение всех кодов без адаптера — это критерий и работа арки 51.
- `Schema.fromJsonString` для двух JSON-конфигов проверен на форме и поведении `onExcessProperty`; `projectTools.read`/`readManifest` не запускались с реальными повреждёнными файлами в этой пробе (чтение исходников и pure-проба), это следующий шаг реализации арки.
- `SemVer`, `Path`, `Jsonc`, `FileSystem`, `crypto/Digest` — unstable в 4.2.1; их поведение зафиксировано как граница на будущее, а не рекомендовано к внедрению сейчас. Ветка main Effect ушла на 4.2.2 (плюс исправления после релиза); при обновлении перепроверить `Cache` и `Jsonc`, где изменения есть.
- Никаких приватных данных, трасс или секретов в артефакт не попало; временный каталог пробы удалён.
