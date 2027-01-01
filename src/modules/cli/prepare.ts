import { Cli, z } from "incur";
import {operation} from "./operation.ts";
import {lessonMoments} from "../records/index.ts";
import type { createPrepare } from "../prepare/index.ts";

export function createPrepareCommand(prepare: ReturnType<typeof createPrepare>) {
  return Cli.create("prepare",{
    description:"Read project direction, milestone, lessons, work orientation and tool availability. The lesson section is the complete compact index of headings and conditions (no page cutoff); open one with memory show. An explicit --moment lists tools that declared that moment with state: active (callable), not_connected (trusted bundled, connect CTA), unavailable (issue/revision), disabled_by_owner or archived_by_owner (owner decision, never bypassed). Ask for tools by role or literal purpose; use --all-tools for the complete catalog. No task guessed, no handlers executed, no records written. When no ISA exists it explains what is missing and why and returns a structured CTA for recording the first ISA; with a current ISA it guides unlinked open arcs to the current criteria and explicit continuation without recreating the vision.",
    options:z.object({
      query:z.string().optional().describe("Literal search of available descriptions, arcs and lessons; no semantic ranking."),
      moment:z.enum(lessonMoments).optional().describe("Decision moment: narrow lessons to those marked for it plus older unmarked lessons, and list project tools that declared this moment with state (active, not_connected, unavailable, disabled_by_owner, archived_by_owner) and any connect CTA."),
      toolRole:z.enum(["guide","sensor","gate"]).optional().describe("Choose a kind of help for the current decision. Filter current metadata; no handler executes."),
      allTools:z.boolean().optional().describe("Reveal the complete available tool catalog separately from ordinary orientation."),
      isc:z.string().optional().describe("Exact VISION ISC, including declared arc contributions, not inferred work."),
      limit:z.number().int().min(1).max(100).optional().describe("Maximum items for paged sections (criteria, arcs, contributions, tools); default 12. The lesson index is complete and not cut off by this page."),
      offset:z.number().int().min(0).optional().describe("Page offset for paged sections; repeat with same filters to read remaining items."),
    }),
    run:(c)=>{
      const value=operation(()=>prepare(c.options));
      const vision=value.vision as { cta?:{description:string;commands:{command:string;args?:Record<string,unknown>;options?:Record<string,unknown>;description?:string}[]} };
      return vision.cta?c.ok(value,{cta:vision.cta}):value;
    },
  });
}
