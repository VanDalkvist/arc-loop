import { Cli, Errors, z } from "incur";
import { parse } from "../records/index.ts";
import { failureCode, type FailureCta } from "../failure/index.ts";
import type { ProjectTools, ToolBinding } from "../project-tools/index.ts";

// A JSON Schema default is documentation. Zod's importer normally materializes
// it as an actual missing input. Remove it only from *schema nodes* when
// projecting into Incur; a property literally named "default" is still data.
function withoutTransportDefaults(schema: Record<string, unknown>): Record<string, unknown> {
  const { default: _annotation, ...out } = schema;
  const node = (v: unknown) => v && typeof v === "object" && !Array.isArray(v)
    ? withoutTransportDefaults(v as Record<string, unknown>) : v;
  for (const k of ["properties", "$defs"]) {
    if (out[k] && typeof out[k] === "object") out[k] = Object.fromEntries(
      Object.entries(out[k] as Record<string,unknown>).map(([name,value]) => [name,node(value)]));
  }
  for (const k of ["items","additionalProperties"]) if (k in out) out[k]=node(out[k]);
  for (const k of ["anyOf","oneOf","allOf"]) if (Array.isArray(out[k])) out[k]=(out[k] as unknown[]).map(node);
  return out;
}
/** Native Incur shape for discovery; runtime authority for tool inputs belongs to Effect. */
export function presentToolInput(input: Record<string, unknown>) {
  return z.fromJSONSchema(withoutTransportDefaults(input) as Parameters<typeof z.fromJSONSchema>[0]);
}

// The shell supplies JSON text; native agent clients supply a structured object.
// The advertised package schema stays the single source of input fields.
function jsonInput(shape: z.ZodType) {
  return z.codec(z.union([shape, z.string()]), shape, {
    decode: (value, ctx) => {
      if (typeof value !== "string") return value;
      try {
        return parse(Buffer.from(value));
      } catch (error) {
        ctx.issues.push({
          code: "custom",
          input: value,
          message: error instanceof Error ? error.message : String(error),
        });
        return z.NEVER;
      }
    },
    encode: (value) => value,
  });
}

async function operation<T>(fn: () => T | Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    const hint = (cause as { readonly hint?: unknown } | null | undefined)?.hint;
    const cta = (cause as { readonly cta?: unknown } | null | undefined)?.cta as FailureCta | undefined;
    throw new Errors.IncurError({
      code: failureCode(cause, "PROJECT_TOOL_ERROR"),
      message,
      exitCode: 2,
      retryable: false,
      cause: cause instanceof Error ? cause : undefined,
      ...(typeof hint === "string" && hint ? { hint } : {}),
      ...(cta ? { cta: { description: cta.description, commands: [...cta.commands] } } : {}),
    });
  }
}

const packageArg = z.object({ package: z.string().describe("Installed package name") });
const tool = z.string().optional().describe("Select a particular tool ID in the package");
const select = z.object({ tool });

function registerDelegatedConnect(tools: ProjectTools, commands: ReturnType<typeof Cli.create>) {
  return commands.command("connect", {
    description: "Connect or refresh one trusted bundled Arc Loop tool that is merely not connected in this project. Refuses owner-disabled and owner-archived connections and refuses local or third-party packages. Writes only arc-loop.tools.json metadata: no provider handler is imported or called, no external request or payment is made, settings are preserved and repeated calls are idempotent. A live MCP session must reconnect before calling a newly registered action.",
    args: packageArg,
    options: select,
    run: ({ args, options }) => operation(() => tools.connect(args.package, options.tool)),
  });
}
function registerOwnerTools(tools: ProjectTools, commands: ReturnType<typeof Cli.create>) {
  const settings = jsonInput(z.record(z.string(), z.unknown())).optional();
  return commands
    .command("add", {
      description: "Attach an installed package's tool to this project. Inputs outside the portable schema profile are rejected before provider code loads.",
      args: packageArg,
      options: z.object({ tool, settings }),
      mcp: false,
      run: ({ args, options }) => operation(() =>
        tools.add(args.package, options.tool, options.settings as Record<string, unknown> | undefined)),
    })
    .command("enable", {
      description: "Enable an attached project tool.",
      args: packageArg, options: select, mcp: false,
      run: ({ args, options }) => operation(() => tools.setEnabled(args.package, true, options.tool)),
    })
    .command("disable", {
      description: "Disable an attached project tool.",
      args: packageArg, options: select, mcp: false,
      run: ({ args, options }) => operation(() => tools.setEnabled(args.package, false, options.tool)),
    })
    .command("remove", {
      description: "Remove a project tool connection.",
      args: packageArg, options: select, mcp: false,
      run: ({ args, options }) => operation(() => tools.remove(args.package, options.tool)),
    })
    .command("archive", {
      description: "Archive a project tool connection with an explicit reason.",
      args: packageArg,
      options: z.object({ tool, reason: z.string().regex(/\S/) }),
      mcp: false,
      run: ({ args, options }) => operation(() => tools.archive(args.package, options.reason, options.tool)),
    })
    .command("list", {
      description: "List current project connections and their availability.",
      mcp: false,
      run: () => operation(() => tools.list()),
    });
}

function description(binding: ToolBinding): string {
  return `${binding.purpose}\nRole: ${binding.role}; execution: ${binding.execution}.` +
    (binding.measurement ? `\nMeasurement criterion: ${binding.measurement.criterion}` : "");
}

/** One native command per active binding; this discovery snapshot grants no execution authority. */
export function createToolsCommands(tools: ProjectTools, { owner, onRegistered }: { owner: boolean; onRegistered?: (binding: ToolBinding) => void }) {
  const commands = Cli.create("tools", { description: "Tools selected for this project: discover and call active tools; the executing agent may connect or refresh trusted bundled tools, while owners manage other attachments." });
  if (owner) registerOwnerTools(tools, commands);
  registerDelegatedConnect(tools, commands);
  const calls = Cli.create("call", { description: "Call an active tool selected for this project." });
  let bindings: ToolBinding[];
  try {
    bindings = tools.available();
  } catch {
    // Unavailable project configuration must not block core Arc Loop commands.
    bindings = [];
  }
  for (const binding of bindings) {
    let shape: z.ZodType;
    try {
      shape = presentToolInput(binding.inputSchema);
    } catch {
      // A schema not supported by the native transport is unavailable, not an untyped tool.
      continue;
    }
    calls.command(binding.id, {
      description: description(binding),
      options: z.object({
        payload: jsonInput(shape).describe("Structured input defined by the project tool; use JSON text in CLI."),
      }),
      run: ({ options }) => operation(() => tools.invoke(binding, options.payload)),
    });
    onRegistered?.(binding);
  }
  return commands.command(calls);
}
