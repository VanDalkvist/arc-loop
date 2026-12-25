# 40 · Независимое ревью: прежняя подсказка не закрепляла измеритель

Кандидат [5f2e8f5](https://github.com/VanDalkvist/arc-loop/tree/5f2e8f5ddfeac5fc3705db0e307d2ff2db11d92d), review независимого неавтора; [Run 2](../../../.arc-loop/arcs/arc-000040/loops/loop-000001/turns/turn-000001/runs/run-000002/observations.json) — FAILED. Отдельно от [реальных холодных проб](arc-40-cold-operator-evidence.md).

**P1 · Смена договора между планом и проверкой.** В disposable проекте подключён provider-a, id state-signal, criterion «The changed target has the expected state.». Исполнитель выбрал его:

```sh
arc-loop arc plan arc-000001 --question 'Does A report the action?' --sensor state-signal --prediction '{"goal":"Is one operation in the target confirmed?","observation":"Target exists","hypothesis":"The operation was recorded","alternative":"The operation did not happen","intervention":"Inspect target","falsifier":"Signal negative or no coverage"}'
```

Контрольный вызов A на этих же байтах — FAILED; затем владелец убрал A и подключил B. B имеет **тот же ID и criterion, другой package и contract**. Команда из старой CTA

```sh
arc-loop arc check arc-000001 --target target.ts --sensor state-signal --question 'Does A report the action?' --hypothesis 'The operation was recorded'
```

вызвала B, счётчик B +1, SATISFIED. Аналогичный результат получен в уже открытой MCP-сессии, где B указан reconnect_required для direct leaf. Отзыв без замены работает; уже записанная квитанция A не подменяется. Проблема именно до первого измерения или на новом sample.

**P2 · Повтор и адрес.** После замены на provider-c с изменённой строкой договора точный повтор команды plan выше создал turn-000002, хотя вход не менялся. Даже без замены средства два валидных витка с одинаковыми вопросом и гипотезой и разными опровержениями дали AMBIGUOUS_PLAN у обеих CTA check/assign. Подсказка не адресует конкретный план.

## Первичная опора

Автор работы отдельно прочитал оригинальные записи ревьюера в его временном потребителе, пересчитал Plan/Assignment/Observation/Result связи и SHA сценариев. Результаты не повторялись и материалы не менялись.

| Наблюдение | SHA256 |
|---|---|
| A, arc-000002/loop-000001/turn-000001/run-000001/result.json, FAILED | `4a1008399bba0d2006ace785d1484292943c2acff16e66641fa1344f94356b50` |
| B, CLI arc-000001/loop-000001/turn-000001/run-000001/result.json, SATISFIED | `c6ee967bdf50966f6fe27bd8a79a3651a54a9ec054d60d97dd98c2039091a48c` |
| B, MCP arc-000004/loop-000001/turn-000001/run-000001/result.json, SATISFIED | `713fc8b72948d25ca722a9800f431d14b157ff17339e39be8dcd09b2b41b0778` |
| Исходный arc-000001 turn-000001/plan.json | `a146a41a9e443f57634f7b7fe5f25a1d4548c6a16965ef75ffa5fb83c1d00f1a` |
| Лишний turn-000002/plan.json | `f473cc44c7dd1f9f2c888b03bfa9dd33ec53097dcb5b24f29ce1dc503c68ce23` |
| CLI сценарий / лог | `985a7fc673d5ca6709b45ad31ff72793234e5e2ea9914fd05e5e5702e40847b0` / `65d0baa353f09bb3e1bd27448afa945d92a4a890e4b5ac096ab6a0b41ba50b29` |
| MCP сценарий / лог | `6dea7adcde5890f16af9e3a3db403002273e2f0515e72465fcc28b0452c13960` / `a6c5a2651dab1949bb69ae9e29ba8eb9650986397a7b5c5f032dcbb2f4fa1dbe` |

Причина: [Plan сохраняет только текст](https://github.com/VanDalkvist/arc-loop/blob/5f2e8f5ddfeac5fc3705db0e307d2ff2db11d92d/src/modules/arc-actions/planning.ts#L37-L62); [CTA содержит короткий ID](https://github.com/VanDalkvist/arc-loop/blob/5f2e8f5ddfeac5fc3705db0e307d2ff2db11d92d/src/modules/cli/guidance.ts#L35-L47); [ID повторно разрешается из текущего каталога](https://github.com/VanDalkvist/arc-loop/blob/5f2e8f5ddfeac5fc3705db0e307d2ff2db11d92d/src/modules/cli/arc.ts#L193-L204). Новая гипотеза: явно выбранная идентичность самого договора хранится вместе с проверяемым условием и доходит до назначенного предмета; CTA адресует точный Turn, точный повтор восстанавливает прежнее намерение, отозванный/заменённый договор не исполняется. Исторический ручной путь 39 не подделывает недостающую привязку. Совместимая переупаковка того же договорного identity остаётся допустимой при текущем владельческом подключении. Это новый виток той же 40, не смена обещания.
