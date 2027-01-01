#!/usr/bin/env node
import {createActions} from '../modules/arc-actions/index.ts';
import { fail } from '../modules/failure/index.ts';
import {createPlanning} from '../modules/arc-actions/planning.ts';
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createEvidenceDelivery } from "../modules/evidence-delivery/index.ts";
import { createPrepare } from "../modules/prepare/index.ts";
import { createPrepareCommand } from "../modules/cli/prepare.ts";
import { createVision } from "../modules/vision/index.ts";
import { createVisionCommands } from "../modules/cli/vision.ts";
import { createHistoryCommands } from "../modules/cli/history.ts";
import { createCli } from "../modules/cli/index.ts";
import { createToolsCommands, presentToolInput } from "../modules/cli/project-tools.ts";
import { createProjectTools, type ToolBinding } from "../modules/project-tools/index.ts";
import { openStore } from "../modules/artifact-store/index.ts";
import { createInquiry } from "../modules/inquiry/index.ts";
import { createArcOutcomes } from "../modules/arc-outcome/index.ts";
import { createReviews } from "../modules/review/index.ts";
import { createMemory, readProjectLesson } from "../modules/memory/index.ts";
import { createProvenance } from "../modules/provenance/index.ts";
import { createArcResearch } from "../modules/arc-research/index.ts";
import { type Instrument, type LessonMoment } from "../modules/records/index.ts";
import { identifyInstrument } from "../modules/instrument/index.ts";

// --mcp is Incur's native stdio server mode, not a one-shot shell command.
// The embedded CLI and persistent server must never change their host's exit status.
const argv = import.meta.main ? process.argv.slice(2) : [];
const oneShotShell = import.meta.main && !argv.includes("--mcp");
// Incur hashes the entire command tree for skill staleness, not the authored
// SKILL.md. Skill installation/listing therefore uses a stable core-only view.
// Ordinary compositions have project-specific commands and must not emit sync CTAs.
// Help can keep native skill help enabled: Incur skips the staleness check there.
const valuedGlobalFlags = new Set(["--format", "--filter-output", "--token-limit", "--token-offset"]);
const tokens = argv.filter((token, index) =>
  !token.startsWith("-") && !valuedGlobalFlags.has(argv[index - 1] ?? ""));
const command = tokens[0] === "arc-loop" ? tokens[1] : tokens[0];
const skillCommand = command === "skills" || command === "skill";
const help = argv.includes("--help") || argv.includes("-h");
const agentDiscovery = argv.includes("--llms") || argv.includes("--llms-full");
const store = openStore(process.cwd());
const vision = createVision(store);
let identity: Instrument | undefined;
let delivery: ReturnType<typeof createEvidenceDelivery> | undefined;
const inquiry = createInquiry(store, () => identity ??= identifyInstrument(), (id) => readProjectLesson(store, id),
  { current: () => vision.show(), version: version => vision.show(version) },
  (assignment, observations) => delivery!.verify(assignment, observations));
const ownerPackage = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
  version: string; bundleDependencies: string[]; arcLoop: { defaultTools: string[] };
};
const arcOutcomes=createArcOutcomes(store,inquiry);
const memory=createMemory(store,inquiry.readReceipt);
const projectTools = createProjectTools(process.cwd(), {
  readArc: arcOutcomes.ledger,
  readLessons: (options) => {
    if (options !== undefined && (typeof options !== "object" || options === null || Array.isArray(options)))
      fail("INVALID_LESSON_OPTIONS");
    const moment = options === undefined ? undefined : options.moment;
    if (moment !== undefined && typeof moment !== "string") fail("INVALID_LESSON_MOMENT");
    return memory.index(moment === undefined ? {} : { moment: moment as LessonMoment });
  },
  presentInputSchema: presentToolInput,
  distribution: { root: fileURLToPath(new URL("../../", import.meta.url)), packages: ownerPackage.bundleDependencies, defaults: ownerPackage.arcLoop.defaultTools },
});
const reviews=createReviews(store,inquiry,vision,arcOutcomes);
const provenance = createProvenance(vision,
  () => inquiry.arcIds().flatMap(arcId => {
    const arc = inquiry.arc({ arcId });
    const binding = inquiry.visionBinding({ arcId });
    if (!binding || arc.schemaVersion !== 4) return [];
    return [{ arcId: arc.arcId, idealState: arc.idealState, criteria: arc.criteria,
      vision: { version: binding.version, sha256: binding.sha256, contributions: binding.contributions },
      origin: binding.origin, ...(binding.reason !== undefined ? { reason: binding.reason } : {}) }];
  }),
  arcId => {
    const position = arcOutcomes.ledger(arcId).position;
    return { verdict: position.verdict, ...(position.decisionId === undefined ? {} : {decisionId: position.decisionId}), summary: position.summary };
  });
const research = createArcResearch(process.cwd(), { decision: vision.decision, need: provenance.isc, lesson: memory.show });
const readyDelivery = createEvidenceDelivery(process.cwd(),projectTools,inquiry.writableAssignment,inquiry.record);
delivery = readyDelivery;
const cli = createCli({
  planning:createPlanning(inquiry,vision.show),
  actions:createActions(store,inquiry,arcOutcomes,readyDelivery),
  syncSkills: skillCommand || help,
  arcOutcomes,
  reviews,
  memory,
  research,
  version: ownerPackage.version,
  availableTools: projectTools.available,
});
// Owner verbs are not part of the embedded instance or agent-facing discovery.
const ownerShell = oneShotShell && !agentDiscovery && !skillCommand && command !== "mcp";
if (!skillCommand) {
  const registered = new Map<string, ToolBinding>();
  cli.command(createToolsCommands(projectTools, { owner: ownerShell, onRegistered: binding => registered.set(binding.id, binding) }));
  cli.command(createPrepareCommand(createPrepare(process.cwd(),vision.show,memory.index,projectTools.catalog,
    ()=>inquiry.arcIds().map(arcId=>inquiry.arc({arcId})),
    arcId=>inquiry.visionBinding({arcId}),
    arcId=>arcOutcomes.card(arcId),registered)));
  cli.command(createVisionCommands(vision, reviews, provenance));
  cli.command(createHistoryCommands(process.cwd()));
}

export default cli;
if (import.meta.main)
  await cli.serve(argv, {
    exit: (code) => {
      process.exitCode = code === 0 ? 0 : 2;
    },
  });
