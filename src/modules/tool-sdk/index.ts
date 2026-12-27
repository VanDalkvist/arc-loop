import { JsonSchema, Schema } from "effect";
import { PortableInput, compileToolInputSchema } from "./input-schema.ts";

/** Independent axes: what the tool contributes and how it obtains that contribution. */
export const ToolRole = Schema.Literals(["guide", "sensor", "gate"]);
export type ToolRole = typeof ToolRole.Type;

/** Optional decision moments when a project tool may help. Same vocabulary as
 * project lesson moments, not a workflow state; the owner still selects availability. */
export const ToolMoments = Schema.Literals(["planning", "tool-choice", "deviation", "handover", "assessment"]);
export type ToolMoment = typeof ToolMoments.Type;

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

const MemberPath = Schema.String.check(Schema.isPattern(/^\.\/[a-zA-Z0-9][a-zA-Z0-9._-]*(?:\/[a-zA-Z0-9][a-zA-Z0-9._-]*)*$/u));
export const ToolContractId = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9-]{0,62}$/u));
export type ToolContractId = typeof ToolContractId.Type;
/** A provider-owned measurement contract: which check text it maps, how to build the
 * tool input from an assigned local target, and the pure response interpreter. */
export const ToolMeasurement = Schema.Struct({
  contract: ToolContractId,
  criterion: Schema.String.check(Schema.isPattern(/\S/u)),
  entry: MemberPath,
  input: Schema.String.check(Schema.isPattern(/^[A-Za-z_$][A-Za-z0-9_$]*$/u)),
  interpret: Schema.String.check(Schema.isPattern(/^[A-Za-z_$][A-Za-z0-9_$]*$/u)),
});
export type ToolMeasurement = typeof ToolMeasurement.Type;

export const ToolDescriptorFields = {
  id: ToolId,
  role: ToolRole,
  execution: ToolExecution,
  purpose: Schema.String.check(Schema.isPattern(/\S/u)),
  inputSchema: ToolInputSchema,
  entry: MemberPath,
  export: Schema.String.check(Schema.isPattern(/^[A-Za-z_$][A-Za-z0-9_$]*$/u)),
  moments: Schema.optionalKey(Schema.Array(ToolMoments).check(Schema.isNonEmpty(), Schema.isUnique())),
  measurement: Schema.optionalKey(ToolMeasurement),
} as const;

export const ToolDescriptor = Schema.Struct(ToolDescriptorFields);
export type ToolDescriptor = typeof ToolDescriptor.Type;

function manifestOf<D extends Schema.Constraint>(descriptor: D) {
  return Schema.Struct({
    // Editor association only; the host never loads this URL.
    $schema: Schema.optionalKey(Schema.String.check(Schema.isPattern(/\S/u)).annotate({
      description: "Optional editor schema locator; never resolved by the Arc Loop runtime.",
    })),
    tools: Schema.Array(descriptor).check(Schema.isMinLength(1)),
  });
}
// Selection reads the declarations before validating only the chosen actions.
export const ToolManifest = manifestOf(ToolDescriptor);
export type ToolManifest = typeof ToolManifest.Type;

/** Read-only snapshot for an explicitly invoked sensor. Never a command dispatcher. */
export type ReadArc = (arcId: string) => unknown;
/** Read-only project lesson index for an explicitly invoked guide tool, optionally narrowed by a decision moment. Never applies or edits a lesson. */
export type ReadLessons = (options?: { readonly moment?: string }) => unknown;
export const ToolContext = Schema.Struct({
  readArc: Schema.optionalKey(Schema.declare((x): x is ReadArc => typeof x === "function")),
  readLessons: Schema.optionalKey(Schema.declare((x): x is ReadLessons => typeof x === "function")),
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

/** Author preflight checks every input before a project attaches the package. The
 * envelope reader remains separate: an unselected action must not block a good one. */
export function preflightToolManifest(raw: unknown): ToolManifest {
  const manifest = decodeToolManifest(raw);
  for (const [index, tool] of manifest.tools.entries()) {
    try { compileToolInputSchema(tool.inputSchema); }
    catch (cause) {
      const why = cause instanceof Error ? cause.message : String(cause);
      throw new Error(`tools[${index}] (${tool.id}).inputSchema: ${why}`, { cause });
    }
  }
  return manifest;
}

// The editor projects the syntax of that same PortableInput. Resolving a reference,
// compiling a pattern and checking representable intersections still need preflight.
export const ToolAuthorManifest = manifestOf(ToolDescriptor.mapFields(
  fields => ({ ...fields, inputSchema: PortableInput }),
));
const document = Schema.toJsonSchemaDocument(ToolAuthorManifest, { onExcessProperty: "error" });
export const toolManifestJsonSchema: JsonSchema.JsonSchema = {
  $schema: JsonSchema.META_SCHEMA_URI_DRAFT_2020_12,
  ...document.schema,
  ...(Object.keys(document.definitions).length ? { $defs: document.definitions } : {}),
};

// Public author preflight and host execution share the same data-only input contract.
export { compileToolInputSchema };
