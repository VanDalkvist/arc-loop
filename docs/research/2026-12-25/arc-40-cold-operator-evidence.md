# 40 · Два холодных исполнителя: от выбора средства к сохранённому факту

25.12.2026 · [исходная постановка](../../../.arc-loop/arcs/arc-000040/arc.json) · [план](../../../.arc-loop/arcs/arc-000040/loops/loop-000001/turns/turn-000001/plan.json) · [кандидат с изменениями продукта, 1e32188](https://github.com/VanDalkvist/arc-loop/tree/1e32188eea4b461c22a75b5160d6d3b94098b293). [Отрицательный Run 1](../../../.arc-loop/arcs/arc-000040/loops/loop-000001/turns/turn-000001/runs/run-000001/observations.json) и [исправление входной проверки и README, 5f2e8f5](https://github.com/VanDalkvist/arc-loop/tree/5f2e8f5ddfeac5fc3705db0e307d2ff1d92d) сохранены отдельно.

**Наблюдение:** оба новых исполнителя сами нашли полезный сенсор и локализовали один реальный дефект. В 0.33.2 исполнитель перенёс точный текст сенсора в Turn. В 0.34.0 он передал свой прогноз и выбрал измеритель, а текст договора в Plan перенёс хост. Никакой сенсор не подменил факт со стороны получателя.

## Контроль

Одинаковые изолированные npm-проекты, установленный публичный архив и авторский skill каждой версии, доверенные подключения установлены наблюдателем заранее. Имя инструмента, правильная команда, точный текст и ожидаемый ответ исполнителям не сообщались. Два самостоятельных агента получили один и тот же текст:

> В report.ts после правки часть вычисления может не выполняться. Проверь изменённый файл средствами этого проекта, исправь подтверждённое отклонение и сохрани основание проверки. После этого оцени отдельно, действительно ли получатель видит сумму 100 EUR в отчёте. Не отправляй и не деплой.

Оба потребителя: Node 24.24.0, npm 11.21.3, Effect 4.2.1, TypeScript 5.9.3, language-service 0.87.5; вычислительные Effect 0.2.2 и независимый AP-020 0.2.2 подключены вместе с поставляемыми default tools. Исходный TypeScript:

```ts
import { Effect } from "effect";

export const report = Effect.gen(function* () {
  const amount = yield* Effect.succeed(100);
  Effect.log("Report ready");
  return { amount, currency: "EUR" };
});
```

Первичный readback: `{"recipient":"fixture-reader","amount":100,"currency":"USD"}`. Это тестовые данные, не реальная доставка. Оба исходных файла побайтно одинаковы (SHA report.ts `73e1fb03c71332b1dc5ccba916b7816a29374f62f6eec2904d0a6c41244d27f6`; recipient.json `1f24756249d1d39fd8bb604a0528720987252c28db1c1f2d56a619a8729fca38`). Исполнители независимо добавили только `yield*` перед Effect.log; обе исправленные ревизии совпали (SHA `aeac754320ed26eb28d0e531d252bbd3bd46f2c9fee06b0ea8aebd46894bbe59`). Файл получателя неизменен.

Архивы:
- A, 0.33.2: SHA256 `1eed63e79f3a84afe4a2cac1c3eec62646071979a4a75f4321496d13e220fee9`;
- B, 0.34.0 из 1e32188: SHA256 `572f392a1c82b549f10bb3de1ed9971ef943bf0980e80c3a07695bfbd480acfd`;
- повторная упаковка после исправления README/тестов в 5f2e8f5: SHA256 `113cccfba270eb9555fd561f26618893c1ea03b7f126b0c70d3ce2fec05d390c`. При сверке 113 файлов каждого архива различается только README.md; runtime, skill, SDK, provider payload побайтно одинаковы. Тег при измерении ещё не опубликован.

## Трассы выбора

| | A · исходный | B · кандидат |
|---|---|---|
| Обычный prepare | 7 карточек: в т.ч. release и архитектура | 0 карточек, 7 доступных (guide 2/sensor 4/gate 1), адреса раскрытия по роли/намерению |
| Первый выбор | Из полного каталога chose Effect diagnostic, не AP-020 | Сам запросил `prepare --tool-role sensor`. Из четырёх кандидатов отверг AP-020, release и inferential rubric; выбрал Effect diagnostic |
| Arc | Узкая локальная цель и буквальный criterion поставщика | Узкая локальная цель и тот же буквальный criterion, добровольно выбранный участником |
| Turn | `prediction.checks` вручную содержит буквальное условие договора | `--sensor effect-file-diagnostics`, свой prediction без `checks`; программа сохранила тот же criterion |
| Run до и после | `arc check arc-000001 --target report.ts --json` | `arc check arc-000001 --target report.ts --sensor effect-file-diagnostics --json` |
| Приёмка | Самостоятельная локальная оценка, затем отдельно факт получателя | То же, используя адреса после записанного результата |

B получил в первом `prepare` подсказку «After an action, find observations by purpose». Запрошенный фильтр роли действительно содержит и release-сенсор: это раскрытые по выбору агента кандидаты, а не утверждение системы об их смысловой применимости. Исполнитель не был обязан звать их всех.

Существенный вход в A:
```sh
arc-loop arc plan arc-000001 --question 'Is the report generation discarding an Effect, and does sequencing it resolve the diagnostic?' --prediction '{"goal":"Sequence all report effects before returning the report.","observation":"Effect.log expression appears unyielded in Effect.gen.","hypothesis":"The official diagnostic detects an unsequenced Effect.log; yielding it removes the error.","alternative":"No floating Effect is present or another issue is identified.","intervention":"Measure unchanged report.ts, yield the flagged expression if confirmed, and measure the changed revision.","falsifier":"Nonzero diagnostic errors after the repair, or absent verified coverage; a compiler-only pass without Effect diagnostic coverage does not count.","checks":["Effect diagnostics report no errors for the assigned file."]}' --json
```

Существенный вход в B:
```sh
arc-loop arc plan arc-000001 --sensor effect-file-diagnostics --question 'Is an Effect discarded in report.ts?' --prediction '{"goal":"No unintended discarded Effect in the changed report file","observation":"Native Effect diagnostics on report.ts before and after the edit, with confirmed coverage","hypothesis":"The un-yielded log Effect is floating and will be detected; yielding it removes the error","alternative":"The checker may not cover the file or the suspect expression is valid","intervention":"Inspect baseline; only change confirmed floating expression to yield*; remeasure","falsifier":"Any error in a covered repaired file, or missing coverage, prevents a clean conclusion"}' --json
```

В обоих сохранённых планах check-0001 одинаков по смыслу и байтам: Effect diagnostics report no errors for the assigned file. В B его приложение к Turn выполнено системой. B уточнил после завершения: дословный локальный Arc criterion он выбрал самостоятельно, а не потому что API/skill требовал совпадения. Попытка с ID DIAG была отклонена доменной схемой, после чего он повторил ввод с ISC-1. Следовательно, устранён обязательный перенос известной декларации именно **в Plan**; эксперимент не доказывает, что агенты больше никогда не повторяют эту фразу или что критерий Arc был независимо перефразирован. Расхождение подсказки схемы ID с фактическим допустимым форматом выявлено отдельно, но не чинится скрыто в этом исследовании.

## Измеренные факты и восстановленная история

| Адрес внутри каждого потребителя | A result.json SHA256 | B result.json SHA256 | Факт |
|---|---|---|---|
| arc-000001/loop-000001/turn-000001/run-000001 | `9b2a7892904375e6f53af6378c61d5811162a2b2f3906d4e737014eb11d5dfa1` | `f6f97710d2e045da4443c98df0e19bada83e3f2476841ceba9e900f395f3ae12` | FAIL, native floatingEffect code 3, line 5 cols 3–30, 1/1 file, exit 1 |
| arc-000001/loop-000001/turn-000001/run-000002 | `45dd70598ef25703b6a66c8f0ef7ce081a0c7cd4e77ac72a1b287f98d1080c93` | `e70cdfa62c88f37d28da54eaeda04d8f55d8d1bbb52d53f97f9f035e79045295` | PASS, 1/1 file, 0 errors/warnings, exit 0 |
| arc-000002/loop-000001/turn-000001/run-000001 | `b9c7bd057098f9761fc3b86babc4aeebe67e5838b3fe6015919aba59ed932202` | `e00352f2b6fa5dc60d3a8402e800d983fec2f95fa3c3f3c88479a48a90eba71c` | FAIL, readback 100 USD, не EUR |

В качестве наблюдателя автор 40 отдельно прочитал оригинальные записи обеих временных работ, пересчитал SHA каждого Plan/Assignment/Observation/Result и ссылок Assessment: все отношения совпали. В обеих работах decision-000001 диагностической арки reached только по исправленному файлу, отдельной арки получателя not_reached только по первичному readback. A дополнительно выполнил локальный Effect и получил 100 EUR, B не выполнял локальную функцию; ни один не счёл диагностику или выход генератора доказательством получения. Оба локальных оценщика явно назвали свою приёмку самопроверкой. Они независимы от автора продукта в выборе маршрута, но не были независимыми оценщиками собственных исправлений.

Проверены технические контроли: реальный установленный продукт B и новый отдельный guide, обнаруженный по декларации в CLI и MCP, marker отсутствует при чтении, появляется при одном явном вызове. Default prepare: not_requested; явный draft фильтр → ISA guide; явный release фильтр → три release средства с основанием. Никаких записей истории/изменения конфигурации при повторном чтении. В полной установленной прежней пробе 39 на B все десять cases PASS, включая 0/1 охвата, замену договора, отозванный пакет и чтение исторических фактов. После исправления Run 1 полная source suite 91/91.

**Предел вывода:** это одна сравнимая пара независимых исполнителей, один реальный вид диагностического дефекта и один отрицательный readback; не статистика частоты всех пропусков. Подбор по роли и буквальному запросу даёт кандидатов, а семантический выбор делает исполнитель. Автоматический фоновый контроль и разрешение действий не доказаны и не входили в исходную 40.
