# Arc 40 — проверка сохранённого выбора и точного продолжения

Дата: 2026-12-25. Проверяем [исходный promise](../../../.arc-loop/arcs/arc-000040/arc.json), [первый холодный путь](arc-40-cold-operator-evidence.md), [отрицательные контрпробы 0.34.0](arc-40-independent-binding-counterexample.md) и [поворот после них](../../../.arc-loop/arcs/arc-000040/loops/loop-000001/turns/turn-000002/plan.json). Ничего из прежних записей не заменено.

## Что стало яснее

Содержательный выбор измерителя принадлежит агенту. Перенос уже известного системе условия и повторный поиск того же договора — технический транспорт. Контекстное предложение (CTA) образует мост между ними: карточка активного средства даёт смысл, основание применимости и точный аргумент выбора; Plan фиксирует условие и идентичность выбранного measurement contract. Assignment использует именно этот Check. Проверка актуальной доступности — до выполнения; чтение истории сохраняет прежний факт. Это не автоматический планировщик, не выданное разрешение и не новый тип процессного артефакта. Путь прежнего точного текстового критерия (Arc 39) не заменён новым способом; отсутствующее в старой истории поле не реконструируется.

## Ревизия и поставка

Публичный tag [v0.34.1](https://github.com/VanDalkvist/arc-loop/tree/v0.34.1) при проверке указывает на `1f6a6ea1acb96ae92470055530ebceaabeb6fbbe`. Независимый checkout именно тега, npm ci --offline, npm pack и cmp с ранее испытанным архивом: байты совпали, SHA256 `1d3cc779317731212584fe302a1a88bc0698109deb7d513937ae83178f6f883a`. Чистая установка из этого архива и `arc-loop --version` → 0.34.1. Node 24.24.0, npm 11.21.3. Пакет не опубликован в npm registry; Git tag — проверенная поставка в соответствии с README.

## Холодный исполнитель C (установленный 0.34.1)

Новый исполнитель без истории A/B получил прежнюю задачу, одинаковую начальную копию report.ts и потребительский проект. Он не знал буквального measurement criterion. Обычный prepare: not_requested, без карточек релиза; счётчики 2 guide/4 sensor/1 gate. Для исследуемого изменения использовал prepare --tool-role sensor --all-tools и по назначению выбрал effect-file-diagnostics; AP-020, ISA и release не выбраны. Карточка дала `@arc-loop/effect-quality:effect-file-diagnostics:de3bd15c73cea8d7fc82952d61e8fa04d1384a9bda024ebdc399af06807452dd`. В Plan исполнитель передал этот аргумент и собственный прогноз: гипотеза о dropped computation, falsifier — нет подтверждённого дефекта до исправления, сохраняются ошибки после него либо неполное покрытие.

Plan SHA256 `43acf3fbbd66d055c4b34046fcb227e435eeffca393fbf3c4264a108c2c2c16a`. Не вводил checks вручную. Check получил criterion из декларации. Команда из подсказки, дважды с тем же точным Plan, без имени сенсора или критерия:

```sh
arc-loop arc check arc-000001 --plan arc-000001/loop-000001/turn-000001 --target report.ts --json
```

До исправления: Effect language service реально сообщил floatingEffect code 3, line 5, col 3–30, 1/1 coverage, одна ошибка, FAILED; после добавления yield*: 1/1 coverage, 0 ошибок, SATISFIED. Result SHA256 соответственно `03a46d8600a0e622ce6cdd0653edf618e3553eba92f21565aa8d10517216df04` и `eada9fc5a731aacbf40403f6e0c0a3f102d3895d45f4ccf3b0f6e014917b3748`. Plan и обе Assignment прочитаны обратно, сохранённый contract одинаков. Исполнитель добровольно использовал буквальный текст sensor criterion при первоначальном создании своего Arc (как и B); улучшение доказано для технического перехода Plan → Assignment → Run, не для рождения желаемого состояния Arc.

Отдельный результат для recipient.json: вручную выбранный внешний Check «EUR», фактическая квитанция 100 USD. Точное продолжение arc assign --plan и arc observe --address, FAILED, Result SHA256 `254982979222371f8350db2c352769872a037990858cbc15f77c0eb6e1a0b43a`; исполнитель не счёл зеленый Effect доказательством получения EUR. Никакого send/deploy. Plan SHA256 `dc684e6985ef654fcfcf5453deeed3c90a80e5e3074550892f4ad28406980116`. Эти два маленьких consumer Arcs — контролируемые задачи, не подтверждение реального внешнего продукта и не глобальной ISA.

## Независимый повтор P1/P2

Отдельный reviewer проверил точную исходную ревизию 1f6a6ea (SHA всех изменённых blobs) и сверил архив. Отрицательные тесты запускались на source; поэтому затем мы повторили обе native suites против установленного из тега executable, изменив в копиях тестов только entry path: [contextual-guidance.test.ts](https://github.com/VanDalkvist/arc-loop/blob/v0.34.1/src/modules/cli/contextual-guidance.test.ts) и [measurement-choice-review.test.ts](https://github.com/VanDalkvist/arc-loop/blob/v0.34.1/src/modules/cli/measurement-choice-review.test.ts). 2/2 PASS, raw TAP SHA256 `d429dcadde0db2722f99af6545c8f0429c38f90936cb4808a29f4df16fe5ebc2`.

Независимые контрпробы на source:

- Старый A с FAIL, заменённый B с тем же коротким id/строкой, изменённый текст, другой package с тем же fingerprint, отзыв до первого измерения и новый sample: ожидаемый отказ, ни записи, ни вызова B. Старая карточка до нового Plan также не запускает/не создаёт его; сохранившаяся A Result читается FAILED/CONTRACT_UNAVAILABLE.
- Точный повтор старого plan argv возвращает исходный Plan, без новой записи и без ложного arc check CTA. Новый явный выбор B создаёт новый Turn, SATISFIED. Совместимая переупаковка B 1.0.1 той же идентичности допускается. CLI и MCP, включая ранее зарегистрированную MCP-сессию и reconnect_required.
- При двух одинаковых Q/H, разных falsifier команды --plan обращаются к каждому Plan. Без выбора AMBIGUOUS_PLAN. Две внешние поздние квитанции в обратном порядке попадают в свои Turn.
- При отзыве A во время измерения и подключении B, ответ A сохранён, delivery UNKNOWN_MEASUREMENT_CONTRACT, Result отсутствует. Retry и новый sample без эффекта. После восстановления A доставлен исходный FAILED при ровно одном фактическом вызове; прежняя история 0.34.0 прочитана FAILED/HISTORICAL, байты неизменны.

Первичные записи reviewer, SHA256 перепроверены непосредственно:
| Отдельная запись | SHA256 |
| --- | --- |
| Script probe | 3d6c7ae8e6a0c403f5c9383ccb80e79e6fcbba0a27c9d3a505c66202aaf5ab6c |
| Probe raw log | a07f7146a47c87e50c0d1648396139b23aa3092d256624de655f468da5301249 |
| Delay script | 9cd1e31c7a6f462d2dc3bc4607753610ee3305578c29e3ac81ec60af31118aa1 |
| Delay raw log | 0492f6c92ed436d9e5735752d94ddbbbba0ee5e1a2f1e8074fa8a280115f938f |
| Native TAP (14/14 selected) | d1a785beca25240986c505a9a7587840120eb8f687bcbdaf56f52541ae25f86a |
| Real Effect/AP-020 raw log, byte-identical to earlier probe | c5d563a0cd6ad1e2a11229f6a27cdae5bd5a9ee775682cba92895296cbcdc981 |
| A FAILED result, arc-000002/loop-000001/turn-000001/run-000001 | 9d68d2c19ef6b447305939c2c45eb8a7615fc8aee715acdc96e69ab2e2f466c1 |
| New semantic choice B SATISFIED, arc-000001/loop-000001/turn-000002/run-000001 | 615e638578ce41bfb7a141cc12e697ffcc1f9f8151e646d928153f23ab6c666e |
| Same Turn B compatible repack via CLI, run-000002 | 324fc91b15df9257d4de6fe81ac2a8e1e335865f52cb1ffb3d383268fc46b2c2 |
| Same Turn B repack via MCP, run-000003 | c40e6dc934a6abd63e373893142a8ded5a196cbcd9f779f4e8a9329fccaa3aa9 |
| Late external return, arc-000005/loop-000001/turn-000001/run-000001 | a46289b24d6876429295db0472af279177bfd525fc1d9b1ce11276688e0b5ea5 |
| Late external return, arc-000005/loop-000001/turn-000002/run-000001 | 94a18cf8c1eb606a577947a4065f0581047d60e52634c73caddefe9eb0af1b40 |
| Delayed response, before restoring A | 3d6cb7fe49895ad13ac596dbfe26d7ff4cbadb1a1d82f1e222296a0e0e72556d |
| Restored FAILED result, delayed consumer arc-000001/.../run-000001 | 1511fbbdd4fc4bf007d231f1eeebe259f16b0ec7232f946912e8ce48e899f6b0 |

Reviewer verdict: узкий ACCEPT P1/P2, соседние пути 39/42; новых P1/P2 не обнаружено. Хеши позволяют сверить сырые локальные материалы, сами временные consumer histories не являются частью main.

## Остальные guards и границы

Полный npm test на 1f6a6ea: 92/92; отдельные 8/8 targeted. Установленный 0.34.1: native 39 matrix 10/10, AP-020 через общий measurement path clean SATISFIED/finding FAILED, Effect clean SATISFIED/broken FAILED; 0/1 → INCOMPLETE. Compatible provider repack, changed fingerprint/owner/export, disable/remove, читаемая история; core AP-020 pattern-not-found, 27 файлов. Та же версия установлена для Arc 37 actions и effect-recovery: обе завершились exit 0; 821 старых файлов без изменения, 6 handler/6 language-service вызовов, повторная доставка не запускает измеритель, неизвестный эффект не переигрывается. Независимые 14 selected native tests и real AP-020/Effect подтверждают соседний путь 42 без претензии к полному жизненному циклу любого внешнего SDK.

Новая project-local declaration guide (inferential) видна в подходящем запросе без новой ветви ядра: в синтетическом установленном CLI/MCP контроле до явного вызова нет marker, изменений конфигурации или истории; первый явный вызов оставил ровно один marker. Дефолтная ориентировка не выдает релизные рецепты; смена на release query даёт три подходящих средства, all-tools доступен отдельно; неизвестный контекст честно может дать пусто. Контекстный CTA не является выданным разрешением и не гарантирует универсальную семантическую классификацию, агент выбирает смысловой инструмент. Текстовый путь с уже написанным руками критерием сохраняется. Старые Run1/Run2 40 остаются отрицательными. Локальная assessment относится к замороженному promise Arc 40, не автоматически подтверждает ISA-23/52/41/8.
