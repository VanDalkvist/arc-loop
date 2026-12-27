# 43 · Обычная арка с коробочкой улучшения харнесса (поведенческая проба)

27.12.2026 · Установленный кандидат 0.36.1 (`arc-loop-0.36.1.tgz`, собран из рабочего дерева до релизного коммита; итоговый SHA архива сверяется после коммита). Одноразовый проект-потребитель, не этот репозиторий. Первичные артефакты пробы лежат рядом: [`arc43-behavior-demo/`](arc43-behavior-demo/) — записи Arc Loop (`arc-records/`), продукт (`product/`), `scripts/check-send.mjs` и выводы команд (`demo-logs/`). Это авторская поведенческая проба обычной арки, не независимый исполнитель и не перенос на другую работу; независимая проверка артефактов не-автором запрашивается отдельно.

## Что было в проекте

- Продукт: `product/outbox.json` с `{"sent":true,"body":""}` — получатель открывает пустой отчёт.
- Старая локальная проверка `scripts/check-send.mjs` проверяла только флаг `sent` и проходила (exit 0) при пустом теле: `demo-logs/01a-old-check.txt` (`old_send_check_exit=0`, `recipient_chars=0`).
- Владелец подключил `@arc-loop/harness-improvement` (`demo-logs/01c-tools-add.json`), оба действия активны.

## Путь обычной арки

1. **Планирование.** `arc create` дал CTA `planning`; `arc show` открытой арки — тоже `planning`; `prepare --moment planning` вернул `momentTools` с `harness-change-guide` и `harness-repetition-sensor` (`demo-logs/02..05`). Создана арка `arc-000001` «Recipient reads the full weekly report.» с локальным `ISC-1`, зафиксирован план и назначение `run-000001` на `rev-1-empty-body`.
2. **Отклонение.** `arc observe` вернул `FAILED` и CTA `deviation` (`demo-logs/07-observe-fail.json`); `prepare --moment deviation` показал оба средства (`08`).
3. **Sensor.** Вызван `harness-repetition-sensor` с `arc` и двумя прошлыми случаями (`demo-logs/09-sensor.json`): записанный возврат `arc-000001/.../run-000001` распознан как `repeat_delivery` по `observations[].evidence` без передачи `address`; тот же симптом у другого предмета (`prior-invoice-empty`) — `similar_symptom`; другой возврат (`prior-report-good`) — `new_independent_case`. В `unknowns` остались неизвестные момент/ясность/точность сигнала, причина и отсутствие доказанного ограничения всей системы.
4. **Guide.** Вызван `harness-change-guide` (`demo-logs/10-guide.json`): при `protection.present="no"` отсутствие — единственный `consistent` механизм, остальные `contradicted`; `create` — `consistent`; `move-moment/change/disable` — `not-indicated`; полное обоснование (владелец, место, полномочия, условие пересмотра) принято (`complete=true`), граница про локальный тест присутствует.
5. **Локальное исправление в той же арке.** В проекте появилась локальная проверка `product/check-recipient.mjs` (не пакет): на пустом примере `bad_exit=1`, на полном `good_exit=0` (`demo-logs/11-check-bad.txt`, `12-check-good.txt`). Затем исправлено тело у получателя в `product/outbox.json`; локальная проверка на исправленном файле — exit 0 (`12b-fixed-check.txt`). Содержимое у получателя наблюдено отдельно от проверки: `recipient_body="Weekly report: all sections are present."`, `chars=40`, `contains_report=true` (`demo-logs/13-recipient.txt`).
6. **Лишнее средство.** `harness-change-guide` с уже работающим своевременным, ясным и точным сигналом и `recurrence="repeat-delivery"` и предложением `create` (`demo-logs/16-guide-superfluous.json`): `signalWorked=true`, `leave-alone=consistent`, в `review` — «Facts do not show an absent protection…» и «Recurrence is not established by a repeat delivery…». `arc-loop.tools.json` и `tools list` до/после совпали (`14/18-config`, `15/17-tools`), новых соединений или файлов средства нет.
7. **Второй виток и оценка.** После исправления `arc plan` (новый виток того же вопроса) с двумя проверками и `arc observe` дали `SATISFIED` и CTA `assessment` (`demo-logs/20..22`). `arc assess`:
   - `open` на первом (провалившемся) возврате — «If the same result is unresolved, recover its current question and missing fact; continue only within authority…» и `prepare --moment assessment` (`19`);
   - `reached` после исправленного витка — «Stop if no useful authorized work remains; otherwise compare existing promises…» и `prepare --moment assessment` (`28`);
   - отдельная маленькая арка `arc-000002` с проваленным SMS-возвратом — `not_reached`: «Stop with the negative result, or continue the same promise if justified…» и `prepare --moment assessment` (`27`).
8. **Память.** `arc-loop memory list`: 0 уроков до и после (`10b-memory-before.json`, `29-memory-after.json`). Исправление и проверка защиты не создали урок и не объявлены переносом.

## Границы

- Пробу выполнял автор коробочки в одноразовом проекте; это показывает поведение на реальном пути арки с первичными записями, но не заменяет независимого исполнителя и не доказывает перенос на следующую чужую работу.
- Получатель здесь — файл `product/outbox.json` и его прямое чтение; внешняя доставка и пользовательская приёмка не проверялись.
- `arc show` достигнутой арки по-прежнему не даёт CTA (сохранённое поведение 41); причины продолжить/остановиться видны в ответе `arc assess` и в описании его CTA.
