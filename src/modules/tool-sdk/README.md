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
