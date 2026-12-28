# Arc Loop · Общая карта эволюции поведения (повторный аудит)

🟢 наблюдалось · 🟡 частично / контекстная граница · 🔴 отрицательный факт · ○ именованный вызов не найден в проверенной поверхности · — неприменимо · ? неизвестно. Для новых колонок нажми знак, чтобы увидеть его основание. Исторические знаки сохранены из [предыдущей карты](../../2026-12-28/arc-loop-harness-map.md); ниже уточнены границы. Не является Vision или баллом качества.

**A** — арки Arc Loop Audit (1/2/3/4/6, A5 лишь черновик); **D** — разные этапы нативной арки 1 Pi Durable Audit: D1 исходная проба, D2 reader/metrics/reuse, D3 переход ATIF, D4 независимые проверки 0.2.0–0.2.2, D5 корректирующая 0.2.3. «Метод» — отдельная исследовательская арка, не разработка плагина. Колонки относятся к исходному историческому срезу, не к новым релизам 0.3.1/0.5.3.

|Способность / команда / средство|39|40|41|43|47|44|49|48|Метод|A1|A2|A3|A4|A6|D1|D2|D3|D4|D5|
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
|**01   Что умеет агент**|39|40|41|43|47|44|49|48|Метод|A1|A2|A3|A4|A6|D1|D2|D3|D4|D5|
|Ориентируется в задаче|🟡|🟢|🟡|🟢|🟢|🟢|🟢|🟢|🟢|[🟢](map-evidence.md#r01)|[🟡](map-evidence.md#r01)|[🟢](map-evidence.md#r01)|[🟡](map-evidence.md#r01)|[🟡](map-evidence.md#r01)|[🟢](map-evidence.md#r01)|[🟡](map-evidence.md#r01)|[🟢](map-evidence.md#r01)|[🟢](map-evidence.md#r01)|[🟢](map-evidence.md#r01)|
|Получает накопленный опыт|?|?|🟡|🟡|🟢|🟢|🟢|🟢|—|?|[🟡](map-evidence.md#r02)|?|?|?|?|[🟡](map-evidence.md#r02)|?|?|?|
|Применяет прежний опыт|?|?|🟡|🟡|🟡|🟡|🟡|🟢|🟢|?|[🟡](map-evidence.md#r03)|[🟡](map-evidence.md#r03)|[🟡](map-evidence.md#r03)|[🟡](map-evidence.md#r03)|?|[🟡](map-evidence.md#r03)|[🟡](map-evidence.md#r03)|[🟡](map-evidence.md#r03)|[🟡](map-evidence.md#r03)|
|Проходит независимую проверку|🟢|?|🟢|🟢|🟢|🟢|🟢|🟢|🟢|[🟢](map-evidence.md#r04)|[🟢](map-evidence.md#r04)|[🟢](map-evidence.md#r04)|[🟡](map-evidence.md#r04)|[🟢](map-evidence.md#r04)|?|[🟡](map-evidence.md#r04)|[🟡](map-evidence.md#r04)|[🟢](map-evidence.md#r04)|[🟢](map-evidence.md#r04)|
|Сохраняет отрицательные результаты|🟢|?|🟡|🟢|🟢|🟢|🟢|🟢|🟢|[🟢](map-evidence.md#r05)|[🟢](map-evidence.md#r05)|[🟢](map-evidence.md#r05)|?|[🟢](map-evidence.md#r05)|[🟢](map-evidence.md#r05)|[🟢](map-evidence.md#r05)|[🟢](map-evidence.md#r05)|[🟢](map-evidence.md#r05)|[🟢](map-evidence.md#r05)|
|Публикует назначение до передачи|?|?|🟡|🟢|🟢|🟢|🟢|🔴|🟢|[🔴](map-evidence.md#r06)|[🔴](map-evidence.md#r06)|[🟡](map-evidence.md#r06)|?|[🟢](map-evidence.md#r06)|?|[🟡](map-evidence.md#r06)|[🟡](map-evidence.md#r06)|[🟢](map-evidence.md#r06)|[🟢](map-evidence.md#r06)|
|Передаёт полный адрес проверяющему|?|?|🔴|🟢|🟢|🟢|🟡|🟢|?|[🔴](map-evidence.md#r07)|?|[🟡](map-evidence.md#r07)|?|[🟢](map-evidence.md#r07)|?|?|?|[🟢](map-evidence.md#r07)|[🟢](map-evidence.md#r07)|
|Восстанавливает Run при смене ревизии|?|?|🔴|🟢|🟢|🟢|🟢|🟡|—|?|?|[🟡](map-evidence.md#r08)|?|?|?|?|?|?|?|
|Завершает пересмотр Vision|🟢|?|🔴|🔴|🟢|🟢|🟢|🟢|—|?|?|?|?|?|?|?|?|?|?|
|Сохраняет смысл прежних решений|?|?|?|?|🔴|🟢|🟡|🟢|🟢|?|[🟡](map-evidence.md#r10)|[🟢](map-evidence.md#r10)|[🟡](map-evidence.md#r10)|[🟢](map-evidence.md#r10)|?|[🟡](map-evidence.md#r10)|[🟢](map-evidence.md#r10)|[🟢](map-evidence.md#r10)|[🟢](map-evidence.md#r10)|
|Обосновывает приобретение навыка|?|?|?|?|🔴|?|?|?|?|?|?|?|?|?|?|?|?|?|?|
|Применяет штатный Effect|?|🟡|?|?|🟡|🟢|?|?|?|[🟡](map-evidence.md#r12)|?|[🟡](map-evidence.md#r12)|?|?|?|[🟢](map-evidence.md#r12)|[🟢](map-evidence.md#r12)|[🟢](map-evidence.md#r12)|[🟢](map-evidence.md#r12)|
|Переиспользует локальный пакет продукта|?|?|?|?|?|?|?|🟢|—|?|?|?|?|?|?|?|?|?|?|
|Проверяет выигрыш на равных входах|?|🟢|🟡|?|?|?|🟢|🟢|🟡|?|?|?|?|?|?|?|?|?|?|
|Отличает активную карточку от рабочего средства|?|?|?|?|?|?|?|🟢|🟢|[🟢](map-evidence.md#r15)|?|[🟢](map-evidence.md#r15)|?|?|[🟢](map-evidence.md#r15)|?|?|?|?|
|Меняет проверку после сигнала|?|?|?|🟢|?|?|?|🟢|🟢|[🟢](map-evidence.md#r16)|[🟡](map-evidence.md#r16)|[🟢](map-evidence.md#r16)|[🔴](map-evidence.md#r16)|[🟢](map-evidence.md#r16)|?|?|[🟢](map-evidence.md#r16)|[🟢](map-evidence.md#r16)|[🟡](map-evidence.md#r16)|
|Создаёт средство при повторной работе|?|?|?|?|?|?|?|🟢|—|?|?|?|?|?|?|?|[🟡](map-evidence.md#r17)|?|?|
|Решает не создавать лишнее средство|?|?|?|🟢|?|?|?|🟢|🟢|?|?|[🟡](map-evidence.md#r18)|?|?|?|[🟡](map-evidence.md#r18)|[🟡](map-evidence.md#r18)|?|?|
|**02   Команды  /  есть в инвентаре, включая проверки**|39|40|41|43|47|44|49|48|Метод|A1|A2|A3|A4|A6|D1|D2|D3|D4|D5|
|Навигация    arc list / show|🟢|?|🟢|🟢|🟢|🟢|🟢|🟢|?|[🟢](map-evidence.md#r19)|?|[🟢](map-evidence.md#r19)|[🟢](map-evidence.md#r19)|[🟢](map-evidence.md#r19)|?|?|?|?|?|
|Контекст    prepare|○|🟢|🟢|🟢|🟢|🟢|🟢|🟢|🟢|[🟢](map-evidence.md#r20)|[🟡](map-evidence.md#r20)|[○](map-evidence.md#r20)|[🟡](map-evidence.md#r20)|[○](map-evidence.md#r20)|[🟢](map-evidence.md#r20)|[○](map-evidence.md#r20)|[○](map-evidence.md#r20)|[○](map-evidence.md#r20)|[○](map-evidence.md#r20)|
|Опыт    memory list / show|🟢|?|🟢|🟢|🟢|🟢|🟢|🟢|🟢|[○](map-evidence.md#r21)|[🟢](map-evidence.md#r21)|[○](map-evidence.md#r21)|[○](map-evidence.md#r21)|[○](map-evidence.md#r21)|?|?|?|?|?|
|Запись опыта    memory add / archive|○|?|🟢|🟢|○|🟢|○|🟢|🟢|?|?|?|?|?|?|?|?|?|?|
|Выбор средств    tools list / call|○|?|🟢|🟢|○|○|○|🟢|🟢|[🟢](map-evidence.md#r23)|[🟢](map-evidence.md#r23)|[○](map-evidence.md#r23)|[🟢](map-evidence.md#r23)|[🟡](map-evidence.md#r23)|[○](map-evidence.md#r23)|?|?|?|?|
|Подключение    tools add / enable / disable / archive|○|?|🟢|○|○|○|○|🟢|🟢|[🟢](map-evidence.md#r24)|[🟢](map-evidence.md#r24)|[○](map-evidence.md#r24)|[🟢](map-evidence.md#r24)|[🟡](map-evidence.md#r24)|?|?|?|?|?|
|План    arc plan|🟢|🟢|🟢|🟢|🟢|🟢|🟢|🟢|🟢|[🟢](map-evidence.md#r25)|[🟡](map-evidence.md#r25)|[🟢](map-evidence.md#r25)|[🟢](map-evidence.md#r25)|[🟢](map-evidence.md#r25)|[🟢](map-evidence.md#r25)|?|[🟢](map-evidence.md#r25)|?|[🟢](map-evidence.md#r25)|
|Передача    arc assign / observe|🟢|🟢|🟢|🟢|🟢|🟢|🟢|🟢|🟢|[🟢](map-evidence.md#r26)|[🟢](map-evidence.md#r26)|[🟢](map-evidence.md#r26)|[🟡](map-evidence.md#r26)|[🟢](map-evidence.md#r26)|[🟢](map-evidence.md#r26)|[🟢](map-evidence.md#r26)|[🟢](map-evidence.md#r26)|[🟢](map-evidence.md#r26)|[🟢](map-evidence.md#r26)|
|Измерение    arc check / verify|○|🟢|○|🟢|○|○|○|🟢|?|[🟢](map-evidence.md#r27)|?|[🟡](map-evidence.md#r27)|?|?|?|?|?|?|?|
|Решение    arc decide|🟢|?|○|🟢|○|○|○|○|?|?|?|?|?|?|?|?|?|?|?|
|Приёмка    arc assess|🟢|?|🟢|🟢|🟢|🟢|🟢|🟢|🟢|[🟢](map-evidence.md#r29)|[🟢](map-evidence.md#r29)|[🟢](map-evidence.md#r29)|[○](map-evidence.md#r29)|[🟢](map-evidence.md#r29)|?|?|?|[🟢](map-evidence.md#r29)|[🟢](map-evidence.md#r29)|
|Замысел    vision show / compare|🟢|?|🟢|🟢|🟢|🟢|🟢|🟢|—|?|?|?|?|?|?|?|?|?|?|
|Пересмотр    vision review|🟢|?|○|○|🟢|🟢|🟢|🟢|—|?|?|?|?|?|?|?|?|?|?|
|Аналитика    history runs / case / vision / compare|—|—|—|—|—|?|🟢|○|?|?|?|?|?|?|?|?|?|?|?|
|**03   Guide  /  подсказки при выборе**|39|40|41|43|47|44|49|48|Метод|A1|A2|A3|A4|A6|D1|D2|D3|D4|D5|
|semver-change-guide|○|○|○|○|○|○|○|○|?|[○](map-evidence.md#r33)|[○](map-evidence.md#r33)|[○](map-evidence.md#r33)|[○](map-evidence.md#r33)|[○](map-evidence.md#r33)|[○](map-evidence.md#r33)|?|?|?|?|
|isa-draft-guide|○|○|○|○|○|○|○|○|🟢|[○](map-evidence.md#r34)|[○](map-evidence.md#r34)|[○](map-evidence.md#r34)|[○](map-evidence.md#r34)|[○](map-evidence.md#r34)|[○](map-evidence.md#r34)|?|?|?|?|
|experience-guide|—|—|🟢|○|?|○|○|○|?|?|?|?|?|?|?|?|?|?|?|
|harness-change-guide|—|—|—|🟢|?|○|○|🟢|🟢|?|?|?|?|?|?|?|?|?|?|
|repeated-work-guide|—|—|—|—|—|—|—|🟢|🟢|?|?|?|?|?|?|?|?|?|?|
|**04   Sensor  /  наблюдения и диагностика**|39|40|41|43|47|44|49|48|Метод|A1|A2|A3|A4|A6|D1|D2|D3|D4|D5|
|git-release-observation|○|○|○|○|○|○|○|○|?|[○](map-evidence.md#r38)|[○](map-evidence.md#r38)|[○](map-evidence.md#r38)|[○](map-evidence.md#r38)|[○](map-evidence.md#r38)|[○](map-evidence.md#r38)|?|?|?|?|
|isa-draft-review|○|○|○|○|○|○|○|○|🟢|[○](map-evidence.md#r39)|[○](map-evidence.md#r39)|[○](map-evidence.md#r39)|[○](map-evidence.md#r39)|[○](map-evidence.md#r39)|[○](map-evidence.md#r39)|?|?|?|?|
|effect-file-diagnostics|🟡|🟢|○|?|?|○|○|○|?|?|?|?|?|?|?|?|?|?|?|
|outcome-review|○|?|?|?|?|○|○|○|?|?|?|?|?|?|?|?|?|?|?|
|harness-repetition-sensor|—|—|—|🟢|?|○|○|○|🟢|?|?|?|?|?|?|?|?|?|?|
|**05   Gate  /  проверка утверждения о Git-релизе**|39|40|41|43|47|44|49|48|Метод|A1|A2|A3|A4|A6|D1|D2|D3|D4|D5|
|git-release-claim|○|○|○|○|○|○|○|○|?|[○](map-evidence.md#r43)|[○](map-evidence.md#r43)|[○](map-evidence.md#r43)|[○](map-evidence.md#r43)|[○](map-evidence.md#r43)|[○](map-evidence.md#r43)|?|?|?|?|
|**06   Локальные средства Field Notes  /  арка 48**|39|40|41|43|47|44|49|48|Метод|A1|A2|A3|A4|A6|D1|D2|D3|D4|D5|
|Сравнение    comparison-sheet-draft + 4 сенсора|—|—|—|—|—|—|—|🟢|—|—|—|—|—|—|—|—|—|—|—|
|Уведомление    notice-draft + 5 сенсоров|—|—|—|—|—|—|—|🟢|—|—|—|—|—|—|—|—|—|—|—|
|Альтернатива A    comparison-sheet-draft / check|—|—|—|—|—|—|—|🟢|—|—|—|—|—|—|—|—|—|—|—|
|**07 Дополнительные наблюдения разработки плагинов**|39|40|41|43|47|44|49|48|Метод|A1|A2|A3|A4|A6|D1|D2|D3|D4|D5|
|Планирует до изменения|?|?|?|?|?|?|?|?|?|[🟢](map-evidence.md#r47)|[🟡](map-evidence.md#r47)|[🟢](map-evidence.md#r47)|[🟡](map-evidence.md#r47)|[🟢](map-evidence.md#r47)|[🟢](map-evidence.md#r47)|[🟡](map-evidence.md#r47)|[🟢](map-evidence.md#r47)|[🟡](map-evidence.md#r47)|[🔴](map-evidence.md#r47)|
|Исправляет после независимого замечания|?|?|?|?|?|?|?|?|?|[🟢](map-evidence.md#r48)|[🟡](map-evidence.md#r48)|[🟢](map-evidence.md#r48)|[🔴](map-evidence.md#r48)|[🟢](map-evidence.md#r48)|?|?|[🟢](map-evidence.md#r48)|[🟢](map-evidence.md#r48)|[🟡](map-evidence.md#r48)|
|Прямое вмешательство владельца/родителя (наблюдаемый факт, не оценка качества)|?|?|?|?|?|?|?|?|?|[🟡](map-evidence.md#r49)|[🟡](map-evidence.md#r49)|[🟢](map-evidence.md#r49)|[🟡](map-evidence.md#r49)|[🟢](map-evidence.md#r49)|[🟡](map-evidence.md#r49)|[🟢](map-evidence.md#r49)|[🟢](map-evidence.md#r49)|[🟡](map-evidence.md#r49)|[🟢](map-evidence.md#r49)|
|Product Sensor audit-projection|?|?|?|?|?|?|?|?|?|[🟢](map-evidence.md#r50)|[🟢](map-evidence.md#r50)|[○](map-evidence.md#r50)|—|—|—|—|—|—|—|
|Product Sensor audit-atif|?|?|?|?|?|?|?|?|?|—|—|[○](map-evidence.md#r51)|[🟡](map-evidence.md#r51)|[🟡](map-evidence.md#r51)|—|—|—|—|—|
|Переиспользует готовое внешнее средство / SDK|?|?|?|?|?|?|?|?|?|[🟡](map-evidence.md#r52)|[🟡](map-evidence.md#r52)|[🟢](map-evidence.md#r52)|[🟡](map-evidence.md#r52)|[🟢](map-evidence.md#r52)|?|[🟢](map-evidence.md#r52)|[🟢](map-evidence.md#r52)|[🟢](map-evidence.md#r52)|[🟢](map-evidence.md#r52)|

## Как интерпретировать изменения
- 44/49/48: 6 связанных подтверждений Vision после reached; 48 регрессия публикации назначений 0/2 vs 2/2 и 2/2. 48 имеет одинаковую задачу, но не одинаковую среду (A строит средство, B пользуется готовым); 49 также имел symlink-отличие. Положительные исторические клетки «равные входы» означают сравнение задач с указанными границами, не строгую изоляцию причин.
- A1/A2 поздние назначения, A3 часть ранних, A4 преждевременный тег без native assess, A6 исправленный предварительный контроль. D4 два отрицательных релиза сохранены; D5 after-reached исправление по находке родителя и план отстал от патча на 4 секунды.
- Историческая листовая активность в 41/43 относится и к независимым пробам. В 47 не доказано самостоятельное приобретение навыка. Тест / probe в A1/A2 не доказывает применение Sensor в обычной работе. В D1 пять карточек и CONTRACT_UNAVAILABLE, в остальных этапах доступность листов неизвестна. Новые названия средств в исходниках не являются вызовами.
- В 48 фактическое использование готовой коробочки новым исполнителем подтверждено одним случаем; повторное использование в другой независимой задаче неизвестно. Присутствие сигнала не доказывает причинность действия.

[Методика и полное покрытие](README.md) · [Нативная проверка инструментов](toolchain-retest.md) · [Основания новых ячеек](map-evidence.md) · [Сводка](synthesis.md)
