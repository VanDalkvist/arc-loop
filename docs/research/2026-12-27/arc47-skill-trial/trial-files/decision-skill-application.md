# Применение найденного навыка effect-ts в пробе

- Источник: `.agents/skills/effect-ts/SKILL.md` (PaulRBerg/agent-skills @ `cc2a6b0b796cc77345f558c15f775ac83c9c88a3`, MIT), прочитан на установленной ревизии; `scripts/effect-source.sh` не запускался.
- Проверка установленного API: `node_modules/effect` 4.2.1 (`Schema.TaggedError()`, `Effect.tryPromise`, `Effect.catchTag`, `Effect.runPromise`), а не примеры v3.
- Что изменилось в действии по сравнению с исходным путём:
  1. Разбор `message.split(":")` и ручной цикл повтора заменены на `Effect.tryPromise` на границе чужого кода и `Schema.TaggedError` (`RefundDenied`, `OutcomeUnknown`) для ошибок, пересекающих JSON-границу получателя (critical-rules.md: «Preserve Typed Failures»; «Effect Failures Are Not Thrown Exceptions»; «Wrap foreign throwing code with Effect.try or Effect.tryPromise at the boundary»).
  2. Восстановление идёт через `Effect.catchTag`, а не через текст сообщения; сообщение можно менять без смены кода.
  3. Повтор после `OUTCOME_UNKNOWN` отсутствует: после возможной записи внешний эффект не повторяется; `lost` делает один `ledger.write`.
  4. `Schema.TaggedError` выбран для границы кодирования/API, `Effect.tryPromise` — только для чужого throwing-кода; чистая логика не обёрнута в `Effect.try`.
- Границы: `scripts/effect-source.sh` и `references/testing.md` (@effect/vitest/Vitest) не использовались; новых зависимостей не добавляли.
