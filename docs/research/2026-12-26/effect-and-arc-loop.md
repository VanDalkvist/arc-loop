# Effect 4.2.1 × Arc Loop · где библиотека меняет результат

26 декабря 2026 · [Arc Loop 0.34.1 до 41](https://github.com/VanDalkvist/arc-loop/blob/ffbfa85db8baf6c8f7aded1ddf5bb862b5ddb26d/package.json) · [Effect 4.2.1, исходники выпуска](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Effect.ts) · [API v4](https://effect.website/docs/v4/api/effect/Effect) · [карта наблюдения за 41](https://github.com/VanDalkvist/arc-loop/blob/15c12ad6e79a1eba1af98db92c192f919b2d968c/docs/research/2026-12-26/arc-41-session-map.md)

**Решение по сравнительному анализу:** сохранить Incur для общения с агентом и Arc Loop для истории. Effect уже описывает допустимые данные. Сильнейшая ближайшая возможность — проверять правила на множестве сочетаний фактов. Для исполнения есть другой адресный кандидат: различать отказы при вызове сенсора, не разбирая текст ошибки. Не нужна миграция всего приложения.

## 1. Карта одного измерения

Зелёный — текущая реализация с указанием владельца. Жёлтый — выбор человека или агента. Красный — проверяемая возможность, **не реализованное поведение**. Библиотека работает внутри процесса, это не внешний сервис.

```mermaid
sequenceDiagram
    actor A as Агент
    participant C as Incur CLI и MCP
    participant P as Arc Loop
    participant E as Effect
    participant S as Сенсор
    participant H as История
    rect rgb(255,244,204)
        A->>C: prepare, выбор средства, arc plan --sensor
    end
    rect rgb(217,243,226)
        C->>P: arc check по цели и плану
        P->>E: Schema проверяет вход и договор
        P->>H: Назначение, затем отметка попытки
        P->>S: Вызов обработчика через JS или Promise
        S-->>P: Ответ с охватом
        P->>H: Сохранить ответ до доставки
        P->>E: Result проверяет состав фактов
        P->>H: Наблюдения и результат
        P-->>C: Квитанция и доступное продолжение
    end
    rect rgb(255,244,204)
        A->>C: arc assess с выбранными основаниями
    end
    rect rgb(217,243,226)
        C->>P: Проверить допуск оценки
        P->>E: Array и Record группируют по попытке
        P->>H: Записать допустимую оценку
    end
    rect rgb(255,224,224)
        Note over P,E: Кандидаты, не ещё одна фаза Run
        P-->>E: При вызове — тип ошибки и границы отмены
        E-->>P: В тестах — примеры и воспроизводимый контрпример
    end
```

[Порядок записи и восстановления](https://github.com/VanDalkvist/arc-loop/blob/ffbfa85db8baf6c8f7aded1ddf5bb862b5ddb26d/src/modules/arc-actions/index.ts#L87-L112) · [доставка](https://github.com/VanDalkvist/arc-loop/blob/ffbfa85db8baf6c8f7aded1ddf5bb862b5ddb26d/src/modules/evidence-delivery/index.ts) · [группировка по Run](https://github.com/VanDalkvist/arc-loop/blob/ffbfa85db8baf6c8f7aded1ddf5bb862b5ddb26d/src/modules/arc-outcome/index.ts#L127-L134). Отрисована удачная ветка, не транзакция с внешним миром.

## 2. Где Effect уже работает

На базовом снимке **12 продуктовых TypeScript-файлов** напрямую импортируют `effect`. Из них девять используют Schema и связанные API, два — Result, один — Array/Record. Проверка: `git grep -lE 'from .effect' ffbfa85 -- 'src/**/*.ts' ':!*test*'`. Это инвентаризация прямых импортов, не процент покрытия.

| Потребность | Что делает Effect сейчас | Что остаётся за проектом |
|---|---|---|
| История, версии ISA, проверки, квитанции | [Schema](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Schema.ts) задаёт форму и выводит типы; [декодер](https://github.com/VanDalkvist/arc-loop/blob/ffbfa85db8baf6c8f7aded1ddf5bb862b5ddb26d/src/modules/records/index.ts#L13-L34) отвергает лишние поля | Ожидания, смысл ISC, неизменяемость, канонические байты, происхождение и достаточность доказательства |
| Подключение инструмента | [SDK](https://github.com/VanDalkvist/arc-loop/blob/ffbfa85db8baf6c8f7aded1ddf5bb862b5ddb26d/src/modules/tool-sdk/index.ts) формирует JSON Schema декларации; [компилятор входа](https://github.com/VanDalkvist/arc-loop/blob/ffbfa85db8baf6c8f7aded1ddf5bb862b5ddb26d/src/modules/tool-sdk/input-schema.ts#L34-L52) восстанавливает проверку через JsonSchema и SchemaRepresentation | Владелец включает инструмент. [Incur и Zod](https://github.com/VanDalkvist/arc-loop/blob/ffbfa85db8baf6c8f7aded1ddf5bb862b5ddb26d/src/modules/cli/project-tools.ts#L1-L39) показывают форму клиенту. Нельзя давать транспорту незаметно заполнять отсутствующие данные |
| Полнота Run | [Result](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Result.ts) в [observeCoverage](https://github.com/VanDalkvist/arc-loop/blob/ffbfa85db8baf6c8f7aded1ddf5bb862b5ddb26d/src/modules/run/index.ts) разделяет ошибку структуры и корректно собранный набор. [Inquiry](https://github.com/VanDalkvist/arc-loop/blob/ffbfa85db8baf6c8f7aded1ddf5bb862b5ddb26d/src/modules/inquiry/index.ts#L256) преобразует техническую ошибку | `Result.succeed` может содержать отрицательный замер. Итог FAILED, INCOMPLETE или SATISFIED определяет домен |
| Совместность фактов | [Array](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Array.ts) и [Record](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Record.ts) группируют и сравнивают ID | Нельзя склеивать сумму с одного показа и валюту с другого. Само правило и его границы — Arc Loop |
| Проверка кода потребителя | [effect-quality](https://github.com/VanDalkvist/arc-loop/blob/ffbfa85db8baf6c8f7aded1ddf5bb862b5ddb26d/src/tools/effect-quality/entry.mjs#L51-L68) запускает **отдельный** Effect Language Service | Это не Effect Runtime ядра. Не проверенный файл не равен файлу без ошибок |

**Два разных уровня.** `Result<A,E>` — уже полученное значение или ошибка. `Effect<A,E,R>` — описание действия, которое при запуске может вернуть A, завершиться ожидаемой ошибкой E и требует сервисы R. Обработчик SDK сейчас возвращает `O` или `Promise<O>`. `Effect.gen` в образце потребителя не означает, что весь CLI работает на Effect Runtime.

## 3. Сравнение возможностей и цены замены

Ниже — возможности 4.2.1, не обязательный стек. «Нет» означает, что этот API не подключён к рассматриваемому пути на базовом снимке. Ссылки ведут к исходникам версии, не к примерам из v3.

| Возможность | Чем решаем сегодня | Где пригодится и как проверить | Решение |
|---|---|---|---|
| [Arbitrary](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Arbitrary.ts), генерация, уменьшение примера, replay | Ручные примеры и `node:test` | Дополнить проверки 37/42: порядок, дубликат, пропуск, смешивание попыток. Ошибочная реализация должна дать конкретный контрпример | **Проба прошла**; API `unstable`, только в тестах |
| [Data.TaggedError](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Data.ts), [Schema.TaggedError](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Schema.ts), Result, [catchTag](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Effect.ts) | В [CLI](https://github.com/VanDalkvist/arc-loop/blob/ffbfa85db8baf6c8f7aded1ddf5bb862b5ddb26d/src/modules/cli/operation.ts), [project-tools](https://github.com/VanDalkvist/arc-loop/blob/ffbfa85db8baf6c8f7aded1ddf5bb862b5ddb26d/src/modules/cli/project-tools.ts#L44-L60) и [prepare](https://github.com/VanDalkvist/arc-loop/blob/ffbfa85db8baf6c8f7aded1ddf5bb862b5ddb26d/src/modules/prepare/index.ts#L13-L24) код частично восстанавливается из текста | Одна граница: отказ до вызова, неизвестный исход после отправки, недоступный договор. Изменить сообщение, сохранив код и решение о повторе. Если достаточно поля `code`, не вводить Runtime | **Первый кандидат в продукте** при изменении границы |
| [Effect.tryPromise, Exit, Cause](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Effect.ts) | JS/Promise, исключения и коды возврата | Отделить отказ процесса, дефект адаптера и отмену от обнаруженной ошибки в файле. Сохранить публичный SDK без обязательного Effect для поставщиков | Узкий адаптер, если типизированных данных мало |
| [Scope](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Scope.ts), acquireRelease, timeout, [ChildProcessSpawner](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/process/ChildProcessSpawner.ts) | [release-evidence](https://github.com/VanDalkvist/arc-loop/blob/ffbfa85db8baf6c8f7aded1ddf5bb862b5ddb26d/src/tools/release-evidence/remote.mjs#L67-L90) управляет Git, группой процессов, временем, диском, stdout и stderr | Прерывание во время работы: нет живого дочернего процесса, соблюдены лимиты, временные файлы удалены. Нужен платформенный адаптер. Таймаут сам по себе этого не делает | Сравнить на одном обработчике при реальном дефекте; не ослаблять гарантии |
| [TestClock](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/testing/TestClock.ts), [Schedule](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Schedule.ts), retry | Реальное время и адресное возобновление | Польза для детерминированных тестов сроков и безопасного повторного чтения. TestClock не ускоряет реальный Git, Node-таймер или Language Service | Только часы контролируемой операции. **Не повторять неизвестный внешний эффект** |
| [Context.Service](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Context.ts), [Layer](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Layer.ts) | [Явные фабрики](https://github.com/VanDalkvist/arc-loop/blob/ffbfa85db8baf6c8f7aded1ddf5bb862b5ddb26d/src/composition/arc-loop.ts#L37-L61), передача портов | Разные реализации часов или хранилища в тесте; жизненный цикл общего ресурса. Не маскировать взаимную зависимость Inquiry и Delivery контейнером | Оставить фабрики, пока они проще |
| [Effect.forEach](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Effect.ts), [Semaphore](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Semaphore.ts), [Queue](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Queue.ts), [Stream](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Stream.ts) | Синхронный обход истории, отдельные Promise | Если большая история замедляет ориентацию — ограничить параллелизм независимых чтений, измерить p95 и память, проверить порядок и неполные ответы. Синхронный fs сам не станет асинхронным | По измеренному ограничению. Не запускать одновременно всё меню сенсоров |
| [Cache](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Cache.ts), ScopedCache | Чтение актуальной конфигурации и локальное переиспользование модулей | Возможна экономия на декодировании неизменяемых снимков по digest. Изменяемые полномочия, состав средств и активность урока всегда перепроверять. Кэш может хранить и ошибку | Не кэшировать право запуска по имени |
| [Tracer](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Tracer.ts), [Metric](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Metric.ts), [Logger](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Logger.ts), [OTLP](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/observability/index.ts) | JSON-история, журнал сессии, Git | При неизвестной доставке отделить попытку, возврат, длительность и ошибку. Span не подтверждает, что агент увидел сигнал и изменил действие | Сначала [проверка без сборщика](https://github.com/VanDalkvist/arc-loop/blob/ffbfa85db8baf6c8f7aded1ddf5bb862b5ddb26d/docs/research/2026-12-25/telemetry-from-use-to-decision.md). Экспорт не включать |
| [DecisionModel](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/ai/DecisionModel.ts), [Decision](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/ai/Decision.ts), [EmbeddingModel](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/ai/EmbeddingModel.ts) | Рубрика 42, агент и разрешённые внешние средства; на старте 41 — буквальный поиск | Для 41: сравнить подбор на перефразировке и ложной аналогии. Для 42/43: проверять структуру выводов и сохранять пропуски отдельно. Не доказывает независимость, качество или причинность | `unstable`. Только отдельный выбранный владельцем поставщик, не скрытая модель в ядре |
| [Skill](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/ai/Skill.ts), [McpTest](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/ai/McpTest.ts), [CLI](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/cli/index.ts) | Incur: команды, discovery, CTA, skill, stdio MCP | Skill может проверить формат, не действенность инструкции. McpTest тестирует регистрации **Effect McpServer**, не подменяет наш реальный транспорт | Не делать второй CLI или MCP ради библиотеки |
| [Workflow, Activity, DurableDeferred](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/workflow/index.ts), [SQL](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/sql/index.ts) | [Артефакты](https://github.com/VanDalkvist/arc-loop/blob/ffbfa85db8baf6c8f7aded1ddf5bb862b5ddb26d/src/modules/artifact-store/index.ts#L63-L78), dispatch, response, явное восстановление | Для отдельного долгоживущего исполнителя при реальной необходимости координации машин. Потребуется движок, хранение и правила восстановления | Не вводить вторую историю решений, не превращать Arc в FSM |

## 4. Два выполненных опыта

### A. Проверка свойств реального Run

На Node 26.13.1 и Effect 4.2.1 запущены реальные `observeCoverage` и `assess` из `src/modules/run/index.ts`. Для каждого входа добавлен один PASS, остальные результаты сгенерированы. Проверяются итог при обратном порядке, отказ на пропуске и дубликате. Генератор работает на минимальных объектах функций, не валидирует и не записывает полноценную квитанцию.

**500/500**, seed 41, пропусков генератора нет. Для заведомо неверной контрольной функции «раз есть PASS, всё хорошо» на 32-м примере возник `PASS + BLOCKED`. Правильный итог — `INCOMPLETE`. Повтор через replay вернул тот же вход, уменьшения не понадобилось. Ошибку внедрили только в контроль, не нашли в продукте. Ни независимость поставщика, ни содержательная достаточность счёта так не проверяются.

```js
import { Arbitrary as A, Schema as S, Effect, Result } from 'effect'
import { observeCoverage, assess } from './src/modules/run/index.ts'
const outcomes = A.schema(S.Array(S.Literals(['PASS','FAIL','BLOCKED','NOT_RUN','INCONCLUSIVE'])))
function property(xs, mutant = false) {
  const checks = ['PASS', ...xs].map((outcome,i) => ({ id:`check-${String(i+1).padStart(4,'0')}`,outcome }))
  const key = {arcId:'arc-000001',loopId:'loop-000001',turnId:'turn-000001',runId:'run-000001'}
  const read = rows => observeCoverage({...key,checks}, 'fixture', {...key,assignmentSha256:'fixture',checks:rows})
  const complete = read([...checks].reverse())
  if (Result.isFailure(complete)) return false
  const outcome = mutant ? 'SATISFIED' : assess(complete.success)
  const expected = xs.includes('FAIL') ? 'FAILED' : xs.every(x=>x==='PASS') ? 'SATISFIED' : 'INCOMPLETE'
  return outcome === expected && Result.isFailure(read(checks.slice(1))) && Result.isFailure(read([...checks,checks[0]]))
}
const check = (mutant,opts={runs:500,seed:41}) => Effect.runSync(A.checkEffect(outcomes,x=>property(x,mutant),opts))
const good = check(false), bad=check(true)
console.log(good,bad)
if(bad._tag==='Falsified') console.log('replay',check(true,{replay:bad.replay}).shrunkInput)
```

### B. Почему retry — не возобновление Run

В безопасной имитации счётчик отмечает принятый запрос, после которого теряется ответ. `Effect.retry(Schedule.recurs(1))` вернул `Failure`, **два обращения, два освобождения ресурса**. Оба раза Scope корректно завершился, но повтор создал второй эффект. Это демонстрация политики на счётчике, не сетевой эксперимент и не SIGKILL.

```js
import {Effect,Schedule} from 'effect'
let calls=0, releases=0
const probe=Effect.scoped(Effect.gen(function*(){
  yield* Effect.acquireRelease(Effect.succeed('handle'),()=>Effect.sync(()=>{releases++}))
  calls++ // имитируем уже принятый запрос
  return yield* Effect.fail('response lost')
}))
const result=await Effect.runPromiseExit(probe.pipe(Effect.retry(Schedule.recurs(1))))
console.log(result._tag,{calls,releases})
```

Оба блока воспроизводятся по отдельности из корня установленного снимка через `node --input-type=module` со скриптом на stdin. В `Arbitrary` релизного пакета и тега отличаются комментарии к перегрузкам; сверенные изменения не меняют код. Генератор `unstable`: при смене версии не обещать совместимость replay.

[Scope](https://github.com/Effect-TS/effect/blob/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b/packages/effect/src/Scope.ts) освобождает зарегистрированные ресурсы при закрытии живым runtime. `timeout` запрашивает прерывание и может ждать cleanup; неотменяемая внешняя операция может продолжиться. `SIGKILL` не даёт выполнить финализатор. Поэтому в Arc Loop после dispatch без ответа остаётся `OUTCOME_UNKNOWN`, сохранённый ответ доставляется без нового измерения, готовый результат перечитывается. Реальные разрывы проверяет [отдельный сценарий](https://github.com/VanDalkvist/arc-loop/blob/ffbfa85db8baf6c8f7aded1ddf5bb862b5ddb26d/scripts/acceptance/effect-recovery.mjs).

## 5. Что я бы взял первым

**Одна проверка в тестах 42:** сгенерировать два неполных результата по одному предмету и плану так, что объединение PASS покрывает все проверки, но ни одна попытка их не покрывает. Подать их в реальный допуск `reached`; он обязан отказать. Контроль — один полный совместный показ и отдельно два действительно независимых вопроса. Проверить, ловит ли тест намеренную замену группировки по Run на общее множество. Если ручной тест уже столь же хорошо ловит мутацию, оставить более простой вариант. Это кандидат на применение, не новое обязательство и не изменение работающей 41.
