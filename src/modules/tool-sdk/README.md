# Переносимый вход инструмента

С 0.11 хост принимает объектный вход в переносимом профиле Draft 2020-12. Поставщику по-прежнему достаточно обычного JSON. Исполняемый контракт и его строгая проверка принадлежат [SDK](input-schema.ts); [тесты](input-schema.test.ts) показывают отрицательные примеры. Исторический манифест можно разобрать как данные, но это не делает его исполняемым.

Если форма уже написана на Effect, не переписывайте поля в JSON или Zod. Сгенерируйте JSON при сборке пакета и проверьте его SDK:

```ts
import { Schema } from "effect";
import { compileToolInputSchema } from "arc-loop/tool-sdk";

const Input = Schema.Struct({ target: Schema.String.check(Schema.isMinLength(1)) });
type Input = typeof Input.Type;
const doc = Schema.toJsonSchemaDocument(Input, { onExcessProperty: "error" });
const inputSchema = { ...doc.schema, $defs: doc.definitions };
const accepts = compileToolInputSchema(inputSchema);
if (!accepts({ target: "README.md" }) || accepts({ target: "" })) throw Error("input contract");
// Запишите inputSchema в JSON-декларацию рядом с entry/export инструмента.
```

**При переходе с 0.10:** проверьте примеры через SDK и `arc-loop tools add` в установленном проекте. Обычные поля, обязательность, границы, уникальность, Unicode-паттерны, локальные `$defs/$ref` и представимые комбинации `oneOf/anyOf/allOf` поддержаны. Для запрета лишних полей задайте `additionalProperties: false`. `default` только документирует значение, хост не дописывает его в payload. Входной `integer` ограничен безопасными целыми JS, `multipleOf` принимает положительный безопасный целый делитель.

Это не весь Draft 2020-12. Например, `contains` работал в 0.10, теперь он явно отклоняется при подключении до загрузки модуля; также отклоняются удалённые ссылки, условия, `format`, незнакомые ключи и неподдерживаемые пересечения. Если важная проверка не выражается профилем, оставайтесь на совместимом выпуске либо явно пересмотрите вход и его тесты. Удаление ключа без замены ослабит контракт. Произвольные JS-проверки из авторской Effect Schema тоже не становятся переносимыми автоматически.

## Подсказки редактора для `tools.json`

Экспорт `./arc-loop-tools` в `package.json` может указывать на короткий файл `./tools.json`; прежние имена в опубликованных пакетах тоже допустимы. В новом файле можно указать необязательное корневое поле `$schema`. После публикации соответствующего тега (для этой версии SDK — `v0.15.0`) используйте версионный URL:

```json
{
  "$schema": "https://raw.githubusercontent.com/VanDalkvist/arc-loop/v0.15.0/src/modules/tool-sdk/manifest.schema.json",
  "tools": [{
    "id": "inspect",
    "role": "sensor",
    "execution": "computational",
    "purpose": "Inspect the requested target.",
    "inputSchema": {"type": "object", "properties": {"target": {"type": "string"}}, "required": ["target"], "additionalProperties": false},
    "entry": "./tools",
    "export": "inspect"
  }]
}
```

Это ссылка для редактора; хост не обращается по ней и проверяет манифест по собственному Effect-контракту. В сгенерированном документе первое `$schema` обозначает диалект Draft 2020-12; поле с тем же именем в файле поставщика обозначает адрес подсказок редактора.

Если уже подключённый пакет нельзя менять, настройте редактор отдельно: `json.schemas` в VS Code может связывать маску файлов с URL или локальной копией. Для офлайн-работы из установленного SDK путь к JSON можно получить командой `node -p "require.resolve('arc-loop/tool-sdk/manifest.schema.json')"`; сам этот package specifier не является URI. Изменение даже редакторского поля в каталоге меняет байты и закреплённую ревизию поставщика: не переписывайте уже зарегистрированные пины.

Схема генерируется из Effect в `index.ts`, а не редактируется вручную: `node scripts/emit-tool-manifest.mjs src`. Сборка `dist` проверяет побайтовое равенство с опубликованной производной и экспортирует ту же схему через пакет.
