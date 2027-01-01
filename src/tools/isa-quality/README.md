# ISA quality

Bundled доверенная коробочка для формулировки микро-ISA, активна по умолчанию в проектах без собственного `arc-loop.tools.json`; объявляет момент `planning`. Владелец может отключить или архивировать её; если она лишь не подключена, `prepare --moment planning` показывает `not_connected` и действие `tools connect`. `isa-draft-guide` даёт feedforward-ориентир, `isa-draft-review` предоставляет адресные вопросы для inferential оценки. Обе операции работают на переданном черновике, не открывают арку и не читают её файлы.

Минимальный вход — `idealState`, `criteria: [{id, criterion, probe?:{type,check,threshold,tool}}]`, необязательный `fog: [{id,question,resolveWhen?}]`. Probe и fog пока остаются в черновике; это не схема постоянного хранения арки. Роль агента — интерпретировать вопросы, уточнить критерии и записать их штатным CLI. Структурный сигнал показывает отсутствующий пробный контракт и открытые вопросы, но не объявляет истинность, атомарность или достаточность результата.

[LifeOS ISAFormat v2.30](https://github.com/danielmiessler/LifeOS/blob/b0f3e2457e94c15e747c1f5bc0167ee46e916c66/LifeOS/install/LIFEOS/DOCUMENTATION/ISA/ISAFormat.md) · [ISASystem](https://github.com/danielmiessler/LifeOS/blob/b0f3e2457e94c15e747c1f5bc0167ee46e916c66/LifeOS/install/LIFEOS/DOCUMENTATION/ISA/ISASystem.md).
