# Что источники говорят о ревью арок

В [исследовании на b0e3a0e](https://github.com/VanDalkvist/arc-loop/blob/b0e3a0ecd3d4cf7894b909f0fbc9cd9cca3df5d6/docs/research/2026-12-25/review-and-arc-trust.md) автор явно пометил перенос идей в Arc Loop как интерпретацию (§2). В §5 уверенность одного вывода заметно превышает силу свидетельств. Сверка через Exa.

## Самая сильная рекомендация — адресная проверка по риску (§5.3)

[Фаулер](https://martinfowler.com/articles/continuousIntegration.html#HowDoWeDoPullRequestsAndCodeReviews) описывает Ship / Show / Ask: ждать ревью до интеграции стоит лишь при необходимости. [Бёкелер](https://martinfowler.com/articles/harness-engineering.html#TimingKeepQualityLeft) предлагает выбирать момент проверки по стоимости, скорости и критичности. В [её эксперименте](https://martinfowler.com/articles/sensors-for-coding-agents.html) второй анализ модульности без контекста первого обнаружил пропущенную проблему.

Именно здесь пересказ усиливает источник: «независимая смысловая проверка» у Бёкелер — повторный запуск анализа. Она не устанавливает независимость оценщика. Привлечь другого участника при дорогой ошибке приёмки — обоснованный выбор автора Arc Loop. В пользу него говорят и описанные в §3 пропуски при первой приёмке арки №33.

## Самая сомнительная — признать одну успешную пробу достаточной (§5.2)

«Если проба пройдёт, отдельный обязательный механизм не нужен». Один успех покажет, что агент способен заметить конкретный пробел без подсказки. Частота пропусков при других рисках останется неизвестной. Например, агент может распознать отсутствие доказательства и пропустить ослабление самого критерия.

[Мисслер, ISAFormat v2.30.0](https://github.com/danielmiessler/LifeOS/blob/b0f3e2457e94c15e747c1f5bc0167ee46e916c66/LifeOS/install/LIFEOS/DOCUMENTATION/ISA/ISAFormat.md#L1185-L1194), защищает именно эту границу: «Every project deploy runs the independent code review». Проверяющий сверяется с прежней ISA. Это правило выпуска; о закрытии каждой арки оно ничего не говорит.

Ссылка под именем Голдратта ведёт на [изложение Goldratt Research Labs](https://goldrattresearchlabs.com/introduction-to-toc/). Сам [Голдратт, *The boundaries of TPS*](https://businesswales.gov.wales/sites/main/files/documents/Standing-on-the-Shoulders-of-Giants.pdf), предупреждает: «the application makes assumptions (sometimes hidden assumptions) about the environment». Перенос результата одной пробы на другие условия требует обоснования. Ни один из четырёх источников такого порога достаточности не задаёт.

**Если проба пройдёт,** можно будет утверждать, что в проверенном сценарии агент справился без отдельной стадии S9. Вопрос о других классах риска остаётся открытым.
