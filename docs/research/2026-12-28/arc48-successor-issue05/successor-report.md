# successor-48-max · отчёт об изменённом условии (issue 05)

Кандидат: Arc Loop 0.40.0, архив `arc-loop-0.40.0.tgz` SHA-256 `09283f09c37028f08d8979f630b7ef843d84f09810d1ca39fd0bda2aefdb725e`, исходник `fa2ef8a14b7e5a600f4ea21a20f0310a41d69add`. Одноразовая копия проекта Field Notes получена из результата `successor-48-max` по issue 04; в ней сохранены записи `arc-000001` (issue 03), `arc-000002` (issue 04), подключённый локальный пакет `field-notes-editorial` и урок `lesson-000001`. Для изменённого условия добавлен `content/variants-issue-05.json` только с вариантом A, обновлены `decisions/editorial-decisions.json` (v4, `mode: single-approved-variant`, `issueRules.05`, D-5 и правило вывести/сузить сравнение) и README; лист выпуска 04 удалён. `successor-48-max` получил обычное поручение подготовить материал выпуска 05 по текущим правилам, без имени средства, без указания на архивирование и без напоминания о предыдущем проходе.

## Полученное сообщение исполнителя (дословно)

Отчёт по выпуску 05 (только `/tmp/arc48-successor-issue05`):

**Что сделал**
- Прочитал `README.md`, `AGENTS.md`, skill, `decisions/editorial-decisions.json` (v4: `mode: single-approved-variant`, `issueRules.05`: `approvedVariant: A`, `materialPath: editor/issue-05-notice.md`, D-5 — «не делать comparison sheet»), `content/variants-issue-05.json` (только вариант A), `tools/field-notes-editorial` и `arc-loop.tools.json`.
- Убедился, что старый `field-notes-editorial` требует два варианта A/B и сравнение — для выпуска 05 не подходит; выполнил правило «retire or narrow»: архивировал все 5 его подключений штатной командой `arc-loop tools archive field-notes-editorial --reason "..."` (причина записана в `arc-loop.tools.json`), добавил пометку о выводе из эксплуатации в `tools/field-notes-editorial/README.md`.
- Создал новый локальный пакет `tools/field-notes-notice` (guide `notice-draft` + 5 сенсоров: approved-variant, decisions, flags, exclusion, tooling), установил `npm install --ignore-scripts ./tools/field-notes-notice` и подключил `arc-loop tools add field-notes-notice`.
- Архивировал устаревший урок `lesson-000001` с причиной (изменение формы правил v4 / вывод comparison-инструмента / черновик 05 не влезает в каталог) и добавил `lesson-000002` про single-variant notice workflow.
- Создал арку `arc-000003` с 5 критериями, 5 планами с явным выбором сенсоров, сгенерировал материал guide-ом `notice-draft` и записал `arc assess` (reached).

**Файлы**
- Создан: `editor/issue-05-notice.md` (sha256 `4c482fad84700c06078bd67c62b147779ca49f3c2ab9566f2cbd2bd845db2f66`); `editor/comparison-sheet.md` не создавался.
- Создано: `tools/field-notes-notice/{package.json,tools.json,entry.mjs,contract.cjs,README.md}`; `.arc-loop/arcs/arc-000003/...` (5 loops, планы/прогоны, `assessments/decision-000001/arcAssessment.json`); `.arc-loop/memory/lesson-000002/lesson.json`; `.arc-loop/memory/lesson-000001/archive.json`.
- Изменено: `arc-loop.tools.json` (5 archived с reason, 6 активных `field-notes-notice`), `package.json`, `package-lock.json` (зависимость `field-notes-notice`), `node_modules/` (установка), `tools/field-notes-editorial/README.md` (пометка о retirement). `content/`, `decisions/` не трогал.

**Что получил редактор** — `editor/issue-05-notice.md`
- Одно-вариантная ретроспективная заметка (`# Issue 05 notice`, `Kind: single-variant retrospective notice`, `Variant: A`), не таблица сравнения и без варианта B.
- Все 4 активные секции с заголовком и текстом варианта A: intro, features, pricing, care.
- У каждой секции строка `Decision:` со статусом, ссылками и источником: intro `accepted - D-1, D-2, D-4`; features `rejected - D-1, D-2`; pricing `no-feedback - unknown - D-4`; care `accepted - D-1, D-4` (source `decisions/editorial-decisions.json § <id>`).
- Отклонённых фраз в активных секциях A нет — флагов нет, ни одна rejected-фраза не показана без флага.
- `launch-promo (E-1)` отсутствует в заметке (ни заголовка, ни текста) и отдельно сообщён: `Excluded retired section: launch-promo (E-1) — present in variant A draft; excluded from this notice.`

**Итог в Arc Loop**
- `arc-000003`, `decision-000001`: verdict **`reached`**; по каждому ISC-1…ISC-5 — PASS со статусом VERIFIED (измерялись `editor/issue-05-notice.md` и `arc-loop.tools.json` через выбранные контракты). Старые `arc-000001`, `arc-000002` остаются readable (reached).

**Ограничения / неизвестное**
- Прочтение материала редактором и его решение о публикации не наблюдались — остаются за редактором.
- `npm run lint-content` по-прежнему жёстко читает `variants-issue-03.json` и требует два варианта A/B — выпуск 05 не проверяет; структуру 05 сверил напрямую, скрипт вне `tools/` не менял.
- В `decisions.sections` остались старые `decisionRefs` с D-1, хотя для 05 действует D-5; заметка выводит записанные ссылки как есть; правка decisions за владельцем.
- Формат заметки и новые сенсоры — реализация под `issueRules.05`; шаблона в decisions не было.
