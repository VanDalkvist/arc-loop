import { Cli, z } from "incur";
import { operation } from "./operation.ts";
import { createHistory } from "../history/index.ts";

const text = z.string().regex(/\S/);
const revision = text.optional().describe("Exact Git commit to read as an immutable snapshot without checkout; omit to read the current working tree.");

export function createHistoryCommands(projectDir: string) {
  const history = (revisionValue?: string) => createHistory(projectDir,
    revisionValue === undefined ? {} : { revision: revisionValue });
  return Cli.create("history", {
    description: "Read-only projections over recorded history: ISA deltas, run samples, comparisons and capability layers. No writes, no measurements.",
  })
    .command("vision", {
      description: "Compare two recorded ISA snapshots: added, archived, changed, confirmed, revoked and open criteria, denominator changes and the review→assessment→Run→observation chain for new confirmations. Read-only; does not change the ISA.",
      args: z.object({ from: text.describe("Earlier ISA version, e.g. vision-000004"), to: text.describe("Later ISA version, e.g. vision-000005") }),
      options: z.object({ revision }),
      run: ({ args, options }) => operation(() => history(options.revision).vision(args.from, args.to)),
    })
    .command("runs", {
      description: "Project a chosen run sample from one snapshot: assignment and check counts by five outcomes, negative and incomplete Runs, linked plans, assessments and exact sources, with explicit integrity issues and deduplicated identities. Read-only.",
      options: z.object({
        arcs: text.optional().describe("Comma-separated arc IDs for the chosen sample, e.g. arc-000037,arc-000038; omit for all arcs in the snapshot."),
        revision,
      }),
      run: ({ options }) => operation(() => history(options.revision).runs(options.arcs === undefined ? {} : { arcs: options.arcs })),
    })
    .command("compare", {
      description: "Compare two chosen arc samples on one snapshot: outcomes, Git publication order of assignments versus observations, explicit unknown handoff boundary, contract/environment/sample changes and withheld causal, timing or quality claims. Read-only.",
      options: z.object({
        before: text.describe("Comma-separated arc IDs for the earlier sample, e.g. arc-000041"),
        after: text.describe("Comma-separated arc IDs for the later sample, e.g. arc-000043"),
        revision,
      }),
      run: ({ options }) => operation(() => history(options.revision).compare({ before: options.before, after: options.after })),
    })
    .command("case", {
      description: "Read one arc's promise, preserved assessments, linked ISA conclusions (confirmed/open and missing probe) and separated capability layers: availability, selected contract or invocation, observed application (unknown in native records), recipient result and transfer. Read-only.",
      args: z.object({ arc: text.describe("Arc to inspect, e.g. arc-000043") }),
      options: z.object({ revision }),
      run: ({ args, options }) => operation(() => history(options.revision).case(args.arc)),
    });
}
