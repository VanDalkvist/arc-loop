import { Cli, Errors, z } from "incur";
import type { Inquiry } from "../inquiry/index.ts";
import type { createMemory } from "../memory/index.ts";
import type { Result } from "../records/index.ts";

type CliPorts = {
  inquiry: Inquiry;
  memory: ReturnType<typeof createMemory>;
  input: () => unknown;
  outcome: (r: Result) => void;
  version: string;
};
const arc = z.string().describe("Arc ID: arc-000001");
const loop = z.string().describe("Loop ID within the arc: loop-000001");
const turn = z.string().describe("Turn ID within the loop: turn-000001");
const run = z.string().describe("Run ID within the turn: run-000001");
const runKey = (a: {
  arc: string;
  loop: string;
  turn: string;
  run: string;
}) => ({ arcId: a.arc, loopId: a.loop, turnId: a.turn, runId: a.run });
function operation<T>(fn: () => T): T {
  try {
    return fn();
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    const code =
      (cause as NodeJS.ErrnoException)?.code ??
      /^[A-Z_]+(?=:|$)/.exec(message)?.[0] ??
      "INVALID_INPUT";
    throw new Errors.IncurError({
      code,
      message,
      exitCode: 2,
      retryable: false,
      cause: cause instanceof Error ? cause : undefined,
    });
  }
}
export function createCli({
  inquiry,
  memory,
  input,
  outcome,
  version,
}: CliPorts) {
  const cmd = Cli.create("arc", {
    version,
    description: "Record turns of an inquiry and verify their evidence.",
    format: "json",
    sync: false,
    update: false,
  });
  const runs = Cli.create("run", {
    description: "Record an execution of one frozen turn.",
  })
    .command("start", {
      description:
        "Freeze checks for a target revision; save the returned assignmentSha256 separately.",
      args: z.object({
        arc,
        loop,
        turn,
        run,
        target: z.string(),
        revision: z.string(),
      }),
      run: ({ args }) =>
        operation(() =>
          inquiry.start(runKey(args), args.target, args.revision),
        ),
    })
    .command("record", {
      description:
        "Consume observations JSON on stdin. The run IDs come from the frozen assignment header.",
      run: () =>
        operation(() => {
          const result = inquiry.record(input());
          outcome(result);
          return result;
        }),
    })
    .command("verify", {
      description:
        "Replay persisted evidence with the original instrument; --expect compares the independent assignment digest.",
      args: z.object({ arc, loop, turn, run }),
      options: z.object({
        expect: z
          .string()
          .regex(/^[0-9a-f]{64}$/)
          .optional(),
      }),
      run: ({ args, options }) =>
        operation(() => {
          const r = inquiry.verify(runKey(args), options.expect);
          outcome(r);
          return r;
        }),
    });
  const lessons = Cli.create("memory", {
    description:
      "Optional, evidence-linked interpretations; never automatic policy.",
  })
    .command("add", {
      description:
        "Store a scoped lesson JSON from stdin. Supersede an earlier lesson by ID to correct it.",
      run: () => operation(() => memory.add(input())),
    })
    .command("list", {
      description:
        "Read verified sources, interpretations, and supersession links.",
      args: z.object({ arc }),
      run: ({ args }) => operation(() => memory.list({ arcId: args.arc })),
    });
  return cmd
    .command("open", {
      description: "Name an arc by the outcome a person should experience.",
      args: z.object({
        arc,
        ideal: z.string().describe("Observable ideal state"),
      }),
      run: ({ args }) => operation(() => inquiry.open(args.arc, args.ideal)),
    })
    .command("loop", {
      description:
        "Open a repeatable question within an arc. One loop can contain many turns.",
      args: z.object({ arc, loop, question: z.string() }),
      run: ({ args }) =>
        operation(() =>
          inquiry.openLoop(
            { arcId: args.arc, loopId: args.loop },
            args.question,
          ),
        ),
    })
    .command("turn", {
      description:
        "Freeze a turn proposal from JSON on stdin. A changed prediction or criterion gets a new turn ID.",
      run: () => operation(() => inquiry.propose(input())),
    })
    .command(runs)
    .command("ledger", {
      description:
        "Read original history; another instrument shows HISTORICAL without replaying its assessment.",
      args: z.object({ arc }),
      run: ({ args }) => operation(() => inquiry.ledger({ arcId: args.arc })),
    })
    .command("decide", {
      description:
        "Record an authorized decision and its reason on stdin; link to a verified run. No action is executed.",
      run: () => operation(() => inquiry.decide(input())),
    })
    .command(lessons);
}
