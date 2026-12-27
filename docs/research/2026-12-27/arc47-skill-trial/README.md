# Arc 47 · проба установки и применения готового навыка в разрешённом проекте

27 декабря 2026 · ветка `main` (проба выполнена на `e39e47c` с уже обновлённым skill; релизная версия 0.37.0 зафиксирована коммитом `f51ae03`, архив `arc-loop-0.37.0.tgz` SHA-256 `331a0c7af68033f0a0a8497da73af801ac1d9c79f88de236210f96fe9bf4a31b`) · [обещание](../../../.arc-loop/arcs/arc-000047/arc.json) · [обзор пробы и продукта](arc47-reuse-and-custom.md)

> **Поправка 2026-12-28 (ISA 36, ISC-60).** Первичные факты и файлы пробы ниже сохранены без изменений. Вывод уточнён: проба показывает **работоспособность** штатной установки и применения стороннего навыка в одноразовом проекте, но **не доказывает необходимость и влияние** `PaulRBerg/agent-skills@effect-ts`: официальный `Effect-TS/skills` существует (`155c50c…`, MIT), хотя и является указателем на уже установленный `node_modules/effect/AGENTS.md`; установленный `effect@4.2.1` уже содержит нужные примеры и API, а ядро Arc Loop применило `Data.TaggedError` до этой установки. Формулировка «skill изменил действие» относится только к переходу от заранее дефектного baseline, а не к пользе сверх доступного. Случай не подтверждает положительные ISC-3/ISC-54; см. [поправку, сравнение и контроли](../../2026-12-28/arc47-official-first-refusal.md).

Это **одна авторская проба** в одноразовом проекте `/tmp/arc47-skill-trial` (в репозиторий перенесены первичные файлы в `trial-files/`). Исполнитель и автор реализации — один и тот же агент; независимая проверка показала, что всё нужное уже было в официальных материалах установленного Effect. Перенос на следующую чужую работу не проверялся.

## Что было в проекте до навыка

Одноразовый проект `arc47-skill-consumer` с установленным `effect@4.2.1`, собственным CLI возврата и тестами `npm test` (4 проверки). В `src/refund.mjs` исходный путь разбирал текст ошибки `message.split(":")` и повторял запись в ledger циклом из двух попыток. Исходная арка потребителя записана через Arc Loop CLI из main `e39e47c` (skill `arc-loop` установлен в `.agents/skills/arc-loop/SKILL.md`; в `arc-records` виден `instrument.gitRevision` этой ревизии).

- До навыка `npm test` падал на двух сценариях: `rewritten` возвращал `OUTCOME_UNKNOWN` вместо `INSUFFICIENT_BALANCE`; `lost` делал `ledger.writes = 2` вместо 1 (`trial-files/baseline-test.log`, `baseline-rewritten.json`, `baseline-lost.json`).
- Исходная арка потребителя `arc-000001` сохранила `FAIL` на `run-000001` (`trial-files/arc-records/.../run-000001/observations.json`).

## Поиск, проверка и установка навыка

1. Проверены уже доступные средства: в проекте был только `arc-loop` skill; в `node_modules/effect` — сам пакет 4.2.1 и его `AGENTS.md` (457 строк), без проектного навыка по границе Effect-ошибок.
2. Через существующий CLI экосистемы выполнен `npx skills add PaulRBerg/agent-skills --list`; найден `effect-ts` (`trial-files/discovery-effect-skills.txt`).
3. Источник и права сверены по закреплённому коммиту `cc2a6b0b796cc77345f558c15f775ac83c9c88a3` репозитория `PaulRBerg/agent-skills`: файл `skills/effect-ts/SKILL.md`, лицензия MIT (`LICENSE.md`), установленная копия совпала по SHA-256 с исходным файлом коммита (`4a4f4eb4b5a352442f22a0ea657572124b19cba6dfcf2c0552c27f0eee7054b6`), `skills-lock.json` зафиксировал коммит и hash. См. `trial-files/skill-verification.json`, `trial-files/skills-lock.json`, `trial-files/skill-install.json`.
4. Установка штатным механизмом в проектную область (не глобально): `npx skills@1.12.2 add PaulRBerg/agent-skills --skill effect-ts --agent codex --project -y --no-telemetry --no-config --json`. Audit CLI: Gen Safe, Socket 0 alerts, Snyk Low, `flagged: false`. Скрипт навыка `scripts/effect-source.sh` не запускался; глобальные навыки и конфигурация не менялись.
5. Прочитаны `SKILL.md` и `references/critical-rules.md` установленной ревизии. Установленный `effect@4.2.1` проверен по исходникам в `node_modules/effect` (`Schema.TaggedError`, `Effect.tryPromise`, `Effect.catchTag`, `Effect.runPromise`).

## Какое действие изменилось и что получил получатель

`trial-files/decision-skill-application.md` фиксирует изменение выбора:

- вместо разбора `message.split(":")` и ручного цикла повтора — `Effect.tryPromise` на границе чужого throwing-кода, `Schema.TaggedError` (`RefundDenied`, `OutcomeUnknown`) для ошибок на границе JSON-получателя и восстановление через `Effect.catchTag`;
- формулировка сообщения больше не меняет код; после возможной записи `OUTCOME_UNKNOWN` не повторяется; новых зависимостей нет.

После применения в той же арке потребителя (`arc-000001`, `run-000002`):

- `npm test`: 4/4 PASS (`trial-files/after-test.log`);
- CLI-получатель: `rewritten` → `{"ok":false,"code":"INSUFFICIENT_BALANCE"}`, `lost` → `{"ok":false,"code":"OUTCOME_UNKNOWN"}`, `ok` → `{"ok":true,"receipt":"receipt-A-17"}` (`trial-files/after-*.json`);
- `arc assess arc-000001`: `reached`, `decision-000001` (`trial-files/arc-assessment.json`, `arc-show-assessed.json`); прежний `FAIL` сохранён.

## Контроли

- **Подходящая возможность уже есть** (`controls/existing-capability/`): в копии проекта с уже установленным `.agents/skills/effect-ts` повторная установка не запускалась, состав навыков и `skills-lock.json`/`package*.json` до и после совпали (`skills-before.sha` ≡ `skills-after.sha`, `env-before.sha` ≡ `env-after.sha`), дополнительная проверка формулировки прошла по существующему правилу (`followup-test.log`).
- **Нет полномочий / источник не допущен** (`controls/no-authority/`): проект с политикой владельца, запрещающей установку навыков и изменение состава среды, и задачей PDF-отчёта. Кандидат `anthropics/skills@pdf` не устанавливался; `.agents` отсутствует до и после, дерево глобальных навыков не изменилось, `env-before.json` ≡ `env-after.json` (`unchanged: true`), `outcome/report.pdf` отсутствует, ограничение названо в `outcome/limitation.md`.

## Стоимость по зафиксированным часам (`trial-files/timestamps.log`)

- от старта проекта до установки зависимостей и записи исходного `FAIL`: 21 с (`20:46:11Z` → `20:46:32Z`);
- поиск навыка `skills add --list`: 6 с (`20:46:40Z` → `20:46:46Z`);
- проверка и установка в проект: 4 с (`20:46:59Z` → `20:47:03Z`);
- от конца установки до проверенного результата получателя: 31 с (`20:47:03Z` → `20:47:34Z`), включая чтение правил, правку `refund.mjs` и прогон тестов;
- вся проба до оценки арки потребителя: 2 мин 14 с (`20:46:11Z` → `20:48:25Z`), плюс отдельные контроли.

Сопоставимого замера времени исходного пути реализации для ускорения не проводилось; ускорение не заявляется.

## Границы

- Автор и исполнитель совпадают, поэтому это не независимое поведенческое свидетельство и не перенос; независимая проверка кандидата нужна отдельно.
- Проект и получатель — синтетический CLI/файл в `/tmp`, не внешняя доставка и не production.
- Навык `effect-ts` проверен и применён только на установленной 4.2.1; инструкции `testing.md` про `@effect/vitest` не применялись, скрипт клонирования исходников не запускался.
- Контроль без полномочий не создавал PDF; это отрицательный контроль состава и прав, а не проверка продукта PDF.
