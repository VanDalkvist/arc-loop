# 43 · Независимая проверка 0.36.0 и найденные пробелы

27.12.2026 · Кандидат `dfc2e7a5cd6478a62667cbb7373565c188a74237` (тег `v0.36.0`), архив `arc-loop-0.36.0.tgz` SHA-256 `4a0cb924b7073e108f5cf3f7593ebb839207ccca444b0ab86ca8c638ac4dbb27`. Независимый не-автор: отдельный DeepSeek Max агент `arc41-max`, не участвовавший в реализации 43; репозиторий не менял, пробы — во временной копии. Запрос и ответ сохранены в сессии; здесь первичные факты для следующих витков.

## Что независимо подтвердилось

- Чистое извлечение `git archive dfc2e7a`, `npm ci`, `npm run build`, `npm pack`: архив побайтно совпал с `4a0cb92…`.
- `npm test`: 105/105 PASS; `scripts/acceptance/harness-improvement.mjs` на архиве PASS.
- `moments` есть в `manifest.schema.json`, поле необязательное; старые манифесты без него валидны.
- Поверхности ISC-1 работают: `prepare --moment planning|deviation|assessment` показывает оба средства; CTA после `FAILED`/`SATISFIED` и `arc assess` ведут через `prepare --moment assessment`; `reached` show без planning; `ownerDecision` без отдельного указания.
- Sensor не объявляет причину/частоту/системное ограничение доказанными.

## Находки, требующие исправления до зачёта ISC-2/ISC-3

1. **Guide: `move-moment` согласован с явным `false-warning`.** `fitLate` (`src/tools/harness-improvement/entry.mjs`) смотрел только `present` и `timing`, игнорируя `accuracy`; `options.move-moment.fit` выводился только из `late-delivery`; проверка `review` не замечала `false-warning`. На установленном CLI вход `{present:"yes", timing:"after-decision", clarity:"clear", accuracy:"false-warning"}` с `proposed.action:"move-moment"` дал: `late-delivery=consistent`, `false-warning=consistent`, `move-moment=consistent`, `disable=consistent`, `review:[]`, `complete:true`. Перенос ложного предупреждения не лечит его ошибочность. Нужно требовать `accuracy !== "false-warning"` для `late-delivery`/`move-moment` и явно отражать конфликт в `review`/`fit`.
2. **Sensor при `arc` сравнивает `run.source`, а не `observations[].evidence`.** На арке с одним прогоном (`target:"weekly-report.md"`, `revision:"rev-1"`, наблюдение `evidence:"fixture:report/rev-1"`, `run.source` — путь assignment) вызов `harness-repetition-sensor` с `arc`, тем же `subject`/`revision`/`evidence` и **без** `address` вернул `new_independent_case` (`sameEvidence:false`), хотя с `address` тот же вход даёт `repeat_delivery`. Нужно сопоставлять `observations[].evidence` (учитывать в `sameEvidence`/arc-записях) либо явно требовать `address`.
3. **Мелочь валидации:** `minLength:1` пропускает строки из пробелов; `case.evidence:" "` и `past[0].evidence:" "` после `clean()` дают `sameEvidence:true` и `repeat_delivery` при пустых значениях. Закрыть проверкой непустого после trim значения.

## Что не засчитано

- **ISC-4/ISC-5:** авторский acceptance-скрипт и `npm test` проверяют механику и подготовленные входы, но независимого исполнителя, который сам бы распознал механизм потери, выбрал изменение среды или обоснованно отказался, в кандидате нет. Зелёный скрипт за поведение ISC-4/5 не засчитан; перенос на другую работу не доказан.
- **ISC-1:** кодовых дефектов в моментных поверхностях не найдено; `reached` без CTA и `ownerDecision` без assessment-указания остаются явными границами, не блокерами.
- **Публичный `moments`:** additive, блокера нет.

## Следующий виток

Исправить находки 1–3, добавить регрессионные тесты и проверки в установленной приёмке, выпустить 0.36.1 (patch), затем повторить независимую проверку и отдельно представить поведенческое свидетельство ISC-4/5 (не только скрипт). Негативные факты этого прогона сохранены в `arc-000043/loop-000001/turn-000001/run-000001`.
