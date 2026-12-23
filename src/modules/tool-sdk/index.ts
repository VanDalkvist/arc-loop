import { JsonSchema, Schema } from "effect";

/** Independent axes: what the tool contributes and how it obtains that contribution. */
export const ToolRole = Schema.Literals(["guide", "sensor", "gate"]);
export type ToolRole = typeof ToolRole.Type;

export const ToolExecution = Schema.Literals(["computational", "inferential"]);
export type ToolExecution = typeof ToolExecution.Type;

export const ToolId = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9-]{0,62}$/u));
export type ToolId = typeof ToolId.Type;

/** A provider owns its input schema. Preserve its JSON keywords, not a closed list of them. */
export const ToolInputSchema = Schema.StructWithRest(
  Schema.Struct({ type: Schema.Literal("object") }),
  [Schema.JsonObject],
);
export type ToolInputSchema = typeof ToolInputSchema.Type;

export const ToolDescriptorFields = {
  id: ToolId,
  role: ToolRole,
  execution: ToolExecution,
  purpose: Schema.String.check(Schema.isPattern(/\S/u)),
  inputSchema: ToolInputSchema,
  entry: Schema.String.check(Schema.isPattern(/^\.\/[a-zA-Z0-9][a-zA-Z0-9._-]*(?:\/[a-zA-Z0-9][a-zA-Z0-9._-]*)*$/u)),
  export: Schema.String.check(Schema.isPattern(/^[A-Za-z_$][A-Za-z0-9_$]*$/u)),
} as const;

export const ToolDescriptor = Schema.Struct(ToolDescriptorFields);
export type ToolDescriptor = typeof ToolDescriptor.Type;

export const ToolManifest = Schema.Struct({
  // Editor association only. The runtime validates this as data and never
  // resolves or fetches a schema named by the provider.
  $schema: Schema.optionalKey(Schema.String.check(Schema.isPattern(/\S/u)).annotate({
    description: "Optional editor schema locator; never resolved by the Arc Loop runtime.",
  })),
  tools: Schema.Array(ToolDescriptor).check(Schema.isMinLength(1)),
});
export type ToolManifest = typeof ToolManifest.Type;

export const ToolContext = Schema.Struct({
  projectDir: Schema.String,
  settings: Schema.JsonObject,
});
export type ToolContext = typeof ToolContext.Type;

/** The named ESM function has no runtime dependency on this SDK.
 * Concrete input interfaces need not declare an artificial string index signature;
 * the host checks the actual JSON input against the provider's schema.
 */
export type ToolHandler<I extends object = Schema.JsonObject, O extends Schema.Json = Schema.Json> =
  (input: I, context: ToolContext) => O | Promise<O>;

export function decodeToolManifest(input: unknown): ToolManifest {
  return Schema.decodeUnknownSync(ToolManifest, { onExcessProperty: "error" })(input);
}

// JSON Schema describes the supported JSON boundary; Effect remains authoritative for
// its own refinements. Unicode regex flags are intentional: the emitter otherwise
// approximates regex checks. Provider schema syntax/execution remains a host concern.
const document = Schema.toJsonSchemaDocument(ToolManifest, { onExcessProperty: "error" });
export const toolManifestJsonSchema: JsonSchema.JsonSchema = {
  $schema: JsonSchema.META_SCHEMA_URI_DRAFT_2020_12,
  ...document.schema,
  ...(Object.keys(document.definitions).length ? { $defs: document.definitions } : {}),
};

// Public author preflight and host execution share the same data-only input contract.
export { compileToolInputSchema } from "./input-schema.ts";
