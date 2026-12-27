import { JsonSchema, Schema, SchemaRepresentation } from "effect";

/**
 * Portable execution profile for the data-only `inputSchema` in a tool manifest.
 * This grammar checks the *schema document*, not the tool argument. Effect's native
 * Draft 2020-12 importer checks instances; it assumes a well-formed document and
 * otherwise ignores unrecognised keywords. Unsupported syntax must fail at attachment.
 * This profile does not run provider code or resolve remote references.
 */
const opt = Schema.optionalKey;
const primitive = Schema.Union([Schema.Null, Schema.Boolean, Schema.Finite, Schema.String]);
const typeName = Schema.Literals(["object", "array", "string", "boolean", "null", "number", "integer"]);
const count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));
const positiveInt = Schema.Int.check(Schema.isGreaterThan(0));
const names = Schema.Array(Schema.String).check(Schema.isUnique());
function fields() {
  const branch = Schema.Array(node).check(Schema.isNonEmpty());
  return {
    $schema: opt(Schema.Literal(JsonSchema.META_SCHEMA_URI_DRAFT_2020_12)),
    $defs: opt(Schema.Record(Schema.String, node)),
    $ref: opt(Schema.String.check(Schema.isPattern(/^#\/\$defs\/[^/]+(?:\/[^/]+)*$/u))),
    title: opt(Schema.String), description: opt(Schema.String), default: opt(Schema.Json),
    type: opt(typeName), const: opt(primitive), enum: opt(Schema.Array(primitive).check(Schema.isNonEmpty(), Schema.isUnique())),
    properties: opt(Schema.Record(Schema.String, node)), required: opt(names),
    additionalProperties: opt(Schema.Union([Schema.Boolean, node])),
    items: opt(node), minItems: opt(count), maxItems: opt(count), uniqueItems: opt(Schema.Boolean),
    minLength: opt(count), maxLength: opt(count), pattern: opt(Schema.String),
    minimum: opt(Schema.Finite), maximum: opt(Schema.Finite),
    exclusiveMinimum: opt(Schema.Finite), exclusiveMaximum: opt(Schema.Finite), multipleOf: opt(positiveInt),
    allOf: opt(branch), anyOf: opt(branch), oneOf: opt(branch),
  };
}
// One grammar for schema nodes. Only the tool's top-level input must be an object.
const node: Schema.Codec<Schema.JsonObject> = Schema.suspend(() => Schema.Struct(fields()))
  .annotate({ identifier: "PortableToolInputNode" });
export const PortableInput = Schema.Struct({ ...fields(), type: Schema.Literal("object") });
const strict = { onExcessProperty: "error" } as const;
const documentShape = Schema.decodeUnknownSync(PortableInput, strict);
const isJsonObject = Schema.is(Schema.JsonObject);
/** Compile a published object-input contract. Throw before discovery or invocation
 * when its language is unsupported; never replace the declared rule with an untyped input.
 */
export function compileToolInputSchema(raw: unknown): (value: unknown) => boolean {
  try {
    const document = documentShape(raw);
    const schema = SchemaRepresentation.fromJsonSchemaDocument(
      JsonSchema.fromSchemaDraft2020_12(document), { patterns: "apply" },
    );
    const decode = Schema.decodeUnknownResult(Schema.make<Schema.Codec<Schema.JsonObject>>(schema.ast), strict);
    return value => isJsonObject(value) && decode(value)._tag === "Success";
  } catch (cause) {
    const error = new Error("INVALID_PROVIDER_INPUT_SCHEMA: " + (cause instanceof Error ? cause.message : String(cause)), { cause });
    (error as NodeJS.ErrnoException).code = "INVALID_PROVIDER_INPUT_SCHEMA";
    throw error;
  }
}

