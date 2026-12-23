import { Cli, z } from "incur";
import { payloadOptions, operation } from "./index.ts";
import type { createVision } from "../vision/index.ts";

export function createVisionCommands(vision: ReturnType<typeof createVision>) {
  return Cli.create("vision", { description: "Versioned project ISA; exact historical versions remain available." })
    .command("show", {
      description: "Read the current ISA or a pinned version, its digest, and derived progress.",
      args: z.object({ version: z.string().optional().describe("Version ID; omit to read the latest.") }),
      run: ({ args }) => operation(() => vision.show(args.version)),
    })
    .command("record", {
      description: "Record the first or next complete ISA version. Existing criteria and probes are immutable; archive with a reason and add a new ID.",
      options: payloadOptions("vision"),
      run: ({ options }) => operation(() => vision.record(options.payload)),
    });
}
