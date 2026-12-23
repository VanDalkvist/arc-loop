import { Cli, Errors, z } from "incur";
import { parse } from "../records/index.ts";
import type { ProjectTools, ToolBinding } from "../project-tools/index.ts";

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
    throw new Errors.IncurError({
      code: (cause as NodeJS.ErrnoException)?.code ??
        /^[A-Z_]+(?=:|$)/.exec(message)?.[0] ?? "PROJECT_TOOL_ERROR",
      message,
      exitCode: 2,
      retryable: false,
      cause: cause instanceof Error ? cause : undefined,
    });
  }
}

const packageArg = z.object({ package: z.string().describe("Installed package name") });
const tool = z.string().optional().describe("Select a particular tool ID in the package");
const select = z.object({ tool });

export function createOwnerTools(tools: ProjectTools) {
  const settings = jsonInput(z.record(z.string(), z.unknown())).optional();
  return Cli.create("tools", {
    description: "Owner configuration of the current project's attached tools.",
  })
    .command("add", {
      description: "Attach an installed package's tool to this project.",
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
  return `${binding.purpose}\nRole: ${binding.role}; execution: ${binding.execution}.`;
}

/** One native command per active binding; this discovery snapshot grants no execution authority. */
export function createProjectCommands(tools: ProjectTools) {
  const project = Cli.create("project", { description: "Active tools attached to this project." });
  let bindings: ToolBinding[];
  try {
    bindings = tools.available();
  } catch {
    // Unavailable project configuration must not block core Arc Loop commands.
    return undefined;
  }
  let registered = 0;
  for (const binding of bindings) {
    let shape: z.ZodType;
    try {
      shape = z.fromJSONSchema(binding.inputSchema as Parameters<typeof z.fromJSONSchema>[0]);
    } catch {
      // A schema not supported by the native transport is unavailable, not an untyped tool.
      continue;
    }
    project.command(binding.id, {
      description: description(binding),
      options: z.object({
        payload: jsonInput(shape).describe("Structured input defined by the project tool; use JSON text in CLI."),
      }),
      run: ({ options }) => operation(() => tools.invoke(binding, options.payload)),
    });
    registered++;
  }
  return registered ? project : undefined;
}
