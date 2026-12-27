import { createHash } from "node:crypto";
import { fail } from "../failure/index.ts";
import type { Store } from "../artifact-store/index.ts";
import type { Inquiry } from "../inquiry/index.ts";
import {
  bytes,
  checkId,
  digest,
  validate,
  type CriterionReview,
  type Observation,
} from "../records/index.ts";
import type { Vision } from "../vision/index.ts";
import type { createArcOutcomes } from "../arc-outcome/index.ts";
import type { createVision } from "../vision/index.ts";

type ReviewOutcome = CriterionReview["outcome"];
type ReviewInput = {
  schemaVersion?: 1;
  decisionId?: string;
  visionCriterionId: string;
  base: { version: string; sha256: string };
  outcome: ReviewOutcome;
  reason: string;
  verification?: string;
  missing?: string;
  continuation?: string;
  question?: string;
};
type Fact = {
  criterionId: string;
  loopId: string;
  turnId: string;
  runId: string;
  checkId: string;
  resultSha256: string;
  observation: Observation;
};
type ReviewSummary = {
  reviewId: string;
  sequence: number;
  decisionId: string;
  outcome: ReviewOutcome;
  reason: string;
  visionBase: { version: string; sha256: string };
  verification?: string;
  previousVerification?: string;
  missing?: string;
  continuation?: string;
  question?: string;
  factsSha256: string;
};

const parent = ["vision", "reviews"];
function text(value: unknown, name: string): string {
  if (typeof value !== "string" || !/\S/u.test(value)) fail("INVALID_REVIEW_" + name.toUpperCase());
  return value;
}
const optionalText = (value: unknown, name: string): string | undefined =>
  value === undefined ? undefined : text(value, name);
const conditionOf = (criterion: { id: string; criterion: string; probe: unknown }) => ({
  id: criterion.id, criterion: criterion.criterion, probe: criterion.probe,
});

type BoundArc = Extract<ReturnType<Inquiry["arc"]>, { schemaVersion: 4 }> & {
  vision: NonNullable<Extract<ReturnType<Inquiry["arc"]>, { schemaVersion: 4 }>["vision"]>;
};
type Ledger = ReturnType<ReturnType<typeof createArcOutcomes>["ledger"]>;
function decodeInput(raw: unknown): ReviewInput {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) fail("INVALID_REVIEW_INPUT");
  const value = raw as Record<string, unknown>;
  const allowed = new Set([
    "schemaVersion", "decisionId", "visionCriterionId", "base", "outcome", "reason",
    "verification", "missing", "continuation", "question",
  ]);
  for (const key of Object.keys(value)) if (!allowed.has(key)) fail("UNKNOWN_REVIEW_FIELD", "UNKNOWN_REVIEW_FIELD:" + key);
  if (value.schemaVersion !== undefined && value.schemaVersion !== 1) fail("INVALID_REVIEW_SCHEMA");
  if (value.decisionId !== undefined && (typeof value.decisionId !== "string" || !/^decision-[0-9]{6}$/u.test(value.decisionId)))
    fail("INVALID_REVIEW_DECISION");
  const criterionId = text(value.visionCriterionId, "visionCriterionId");
  if (!/^ISC-[1-9][0-9]*$/u.test(criterionId)) fail("INVALID_REVIEW_VISION_CRITERION");
  const base = value.base;
  if (!base || typeof base !== "object" || Array.isArray(base)) fail("INVALID_REVIEW_BASE");
  const b = base as Record<string, unknown>;
  for (const key of Object.keys(b)) if (key !== "version" && key !== "sha256") fail("UNKNOWN_REVIEW_BASE_FIELD", "UNKNOWN_REVIEW_BASE_FIELD:" + key);
  if (typeof b.version !== "string" || !/^vision-[0-9]{6}$/u.test(b.version)) fail("INVALID_REVIEW_BASE_VERSION");
  if (typeof b.sha256 !== "string" || !/^[a-f0-9]{64}$/u.test(b.sha256)) fail("INVALID_REVIEW_BASE_SHA256");
  const outcome = value.outcome;
  if (outcome !== "confirm" && outcome !== "revoke" && outcome !== "retain" && outcome !== "open" && outcome !== "authority")
    fail("INVALID_REVIEW_OUTCOME");
  const reason = text(value.reason, "reason");
  const verification = optionalText(value.verification, "verification");
  const missing = optionalText(value.missing, "missing");
  const continuation = optionalText(value.continuation, "continuation");
  const question = optionalText(value.question, "question");
  const only = (...names: ("verification" | "missing" | "continuation" | "question")[]) => {
    for (const name of ["verification", "missing", "continuation", "question"] as const)
      if ((value[name] !== undefined) && !names.includes(name)) fail("UNEXPECTED_REVIEW_FIELD", "UNEXPECTED_REVIEW_FIELD:" + name);
  };
  switch (outcome) {
    case "confirm": if (!verification) fail("MISSING_REVIEW_VERIFICATION"); only("verification"); break;
    case "revoke": only(); break;
    case "retain": only(); break;
    case "open":
      if (!missing || !continuation) fail("MISSING_REVIEW_GAP");
      only("missing", "continuation"); break;
    case "authority": if (!question) fail("MISSING_REVIEW_QUESTION"); only("question"); break;
  }
  return {
    ...(value.schemaVersion === undefined ? {} : { schemaVersion: 1 as const }),
    ...(value.decisionId === undefined ? {} : { decisionId: value.decisionId as string }),
    visionCriterionId: criterionId,
    base: { version: b.version, sha256: b.sha256 },
    outcome, reason,
    ...(verification === undefined ? {} : { verification }),
    ...(missing === undefined ? {} : { missing }),
    ...(continuation === undefined ? {} : { continuation }),
    ...(question === undefined ? {} : { question }),
  };
}

function semanticOf(record: Pick<CriterionReview, "arcId" | "visionCriterionId" | "conditionSha256" |
  "factsSha256" | "seenResults" | "outcome" | "reason"> & Partial<CriterionReview>) {
  return {
    arcId: record.arcId,
    visionCriterionId: record.visionCriterionId,
    conditionSha256: record.conditionSha256,
    factsSha256: record.factsSha256,
    seenResults: record.seenResults,
    outcome: record.outcome,
    reason: record.reason,
    ...("verification" in record && record.verification !== undefined ? { verification: record.verification } : {}),
    ...("previousVerification" in record && record.previousVerification !== undefined ? { previousVerification: record.previousVerification } : {}),
    ...("missing" in record && record.missing !== undefined ? { missing: record.missing } : {}),
    ...("continuation" in record && record.continuation !== undefined ? { continuation: record.continuation } : {}),
    ...("question" in record && record.question !== undefined ? { question: record.question } : {}),
  };
}
const sameSemantic = (a: ReturnType<typeof semanticOf>, b: ReturnType<typeof semanticOf>) =>
  bytes(a) === bytes(b);
const summaryOf = (record: CriterionReview): ReviewSummary => ({
  reviewId: record.reviewId, sequence: record.sequence, decisionId: record.decisionId,
  outcome: record.outcome, reason: record.reason, visionBase: record.visionBase,
  factsSha256: record.factsSha256,
  ...(record.outcome === "confirm" ? { verification: record.verification } : {}),
  ...(record.outcome === "retain" ? { previousVerification: record.previousVerification } : {}),
  ...(record.outcome === "open" ? { missing: record.missing, continuation: record.continuation } : {}),
  ...(record.outcome === "authority" ? { question: record.question } : {}),
});
const factKey = (f: Pick<Fact, "criterionId" | "loopId" | "turnId" | "runId" | "checkId">) =>
  [f.criterionId, f.loopId, f.turnId, f.runId, f.checkId].join("/");
const sortFacts = (facts: readonly Fact[]) => [...facts].sort((a, b) => {
  const x = factKey(a), y = factKey(b);
  return x < y ? -1 : x > y ? 1 : 0;
});
const latestFirst = <T extends { sequence: number; reviewId: string }>(items: readonly T[]) =>
  [...items].sort((a, b) => b.sequence - a.sequence || b.reviewId.localeCompare(a.reviewId));

export function createReviews(
  store: Store,
  inquiry: Inquiry,
  vision: ReturnType<typeof createVision>,
  outcomes: ReturnType<typeof createArcOutcomes>,
) {
  function verifyRecord(record: CriterionReview) {
    if (record.sequence < 1) fail("INVALID_REVIEW_SEQUENCE");
    if (digest(record.facts) !== record.factsSha256) fail("REVIEW_FACTS_MISMATCH");
    const assessment = store.read([
      "arcs", checkId("arc", record.arcId),
      "assessments", checkId("decision", record.decisionId),
    ], "arcAssessment");
    if (assessment.arcId !== record.arcId || assessment.decisionId !== record.decisionId)
      fail("REVIEW_ASSESSMENT_MISMATCH");
    const cited = new Set(assessment.evidence.map(ref =>
      [ref.criterionId, ref.loopId, ref.turnId, ref.runId, ref.checkId, ref.resultSha256].join("/")));
    const twin = new Set<string>();
    for (const fact of record.facts) {
      const key = [fact.criterionId, fact.loopId, fact.turnId, fact.runId, fact.checkId].join("/");
      if (twin.has(key)) fail("DUPLICATE_REVIEW_FACT");
      twin.add(key);
      if (!cited.has([fact.criterionId, fact.loopId, fact.turnId, fact.runId, fact.checkId, fact.resultSha256].join("/")))
        fail("REVIEW_FACT_NOT_CITED");
      const receipt = inquiry.readReceipt({
        arcId: record.arcId, loopId: fact.loopId, turnId: fact.turnId, runId: fact.runId,
      });
      if (digest(receipt.result) !== fact.resultSha256) fail("REVIEW_FACT_RECEIPT_MISMATCH");
      const observation = receipt.observations.checks.find(c => c.id === fact.checkId);
      if (!observation || bytes(observation) !== bytes(fact.observation))
        fail("REVIEW_FACT_OBSERVATION_MISMATCH");
    }
    const base = vision.show(record.visionBase.version);
    if (base.sha256 !== record.visionBase.sha256) fail("REVIEW_VISION_BASE_MISMATCH");
    const criterion = base.vision.criteria.find(c => c.id === record.visionCriterionId);
    if (!criterion || digest(conditionOf(criterion)) !== record.conditionSha256)
      fail("REVIEW_CONDITION_MISMATCH");
  }
  function allReviews(): CriterionReview[] {
    const result: CriterionReview[] = [];
    for (const id of store.ids(parent, "review")) {
      const path = [...parent, id];
      if (!store.optional(path, "criterionReview")) {
        try { store.restrict(path, []); }
        catch (error) { if (!store.optional(path, "criterionReview")) throw error; }
        if (!store.optional(path, "criterionReview")) continue;
      }
      store.restrict(path, ["criterionReview.json"]);
      const record = store.read(path, "criterionReview");
      if (record.reviewId !== id) fail("REVIEW_PATH_MISMATCH");
      verifyRecord(record);
      result.push(record);
    }
    return result;
  }
  function factsFor(arc: BoundArc, ledger: Ledger, visionCriterionId: string) {
    const contributions = arc.vision.contributions.filter(l => l.visionCriterionId === visionCriterionId);
    if (!contributions.length) fail("UNLINKED_VISION_CRITERION", "UNLINKED_VISION_CRITERION:" + visionCriterionId);
    const localIds = new Set(contributions.map(l => l.arcCriterionId));
    const facts: Fact[] = sortFacts(ledger.assessmentBasis
      .filter(f => localIds.has(f.reference.criterionId))
      .map(f => ({
        criterionId: f.reference.criterionId,
        loopId: f.reference.loopId, turnId: f.reference.turnId, runId: f.reference.runId,
        checkId: f.reference.checkId, resultSha256: f.reference.resultSha256,
        observation: f.observation,
      })));
    // A check ID is local to one prediction. Other targets and other plans
    // cannot invalidate this review just because they reuse that ID.
    const related = ledger.loops.flatMap(loop => loop.turns.flatMap(turn => {
      const cited = facts.filter(f => f.loopId === loop.loopId && f.turnId === turn.turnId);
      if (!cited.length) return [];
      return turn.runs.flatMap(run => {
        if (!("resultSha256" in run)) return [];
        const checks = run.observations.filter(o => cited.some(f => f.checkId === o.id &&
          turn.runs.some(origin => origin.runId === f.runId && origin.target === run.target)));
        return checks.length ? [{ address: run.address, target: run.target, revision: run.revision,
          resultSha256: run.resultSha256, checks }] : [];
      });
    }));
    return { contributions, facts, related };
  }
  function reasonForLink(arc: BoundArc, ledger: Ledger, localId: string, facts: readonly Fact[]) {
    const local = arc.criteria.find(c => c.id === localId) ?? fail("UNKNOWN_LOCAL_CRITERION", "UNKNOWN_LOCAL_CRITERION:" + localId);
    const mine = facts.filter(f => f.criterionId === localId);
    if (mine.length) return { criterion: local.criterion, facts: mine, factReason: null };
    const reason = !ledger.position.decisionId
      ? "Оценка арки ещё не записана."
      : `В оценке ${ledger.position.decisionId} нет сосланного наблюдения по локальному критерию ${localId}.`;
    return { criterion: local.criterion, facts: mine, factReason: reason };
  }
  function applicable(review: CriterionReview, current: Vision["criteria"][number]) {
    if (current.archive) return false;
    switch (review.outcome) {
      case "confirm":
        return current.verification === review.verification &&
          current.verificationSource?.kind === "criterionReview" &&
          current.verificationSource.reviewId === review.reviewId;
      case "revoke":
        return current.verification === undefined && current.verificationSource === undefined;
      case "retain":
        return current.verification !== undefined && current.verification === review.previousVerification;
      case "open":
      case "authority":
        return true;
    }
  }
  function itemFor(arc: BoundArc, ledger: Ledger,
    recorded: Extract<ReturnType<ReturnType<typeof createVision>["compareArc"]>, { binding: "recorded" }>,
    reviews: readonly CriterionReview[], visionCriterionId: string) {
    const contribution = recorded.contributions.filter(c => c.visionCriterionId === visionCriterionId);
    if (!contribution.length) fail("MISSING_VISION_CONTRIBUTION");
    const original = contribution[0].original;
    const current = contribution[0].current;
    const { contributions, facts, related } = factsFor(arc, ledger, visionCriterionId);
    const links = contributions.map(link => {
      const detail = reasonForLink(arc, ledger, link.arcCriterionId, facts);
      return { arcCriterionId: link.arcCriterionId, ...detail };
    });
    const conditionSha256 = digest(conditionOf(current));
    const factsSha256 = digest(facts);
    const conditionIdentity = { conditionSha256, factsSha256 };
    const matching = latestFirst(reviews.filter(r =>
      r.arcId === arc.arcId && r.visionCriterionId === visionCriterionId &&
      r.conditionSha256 === conditionIdentity.conditionSha256 && r.factsSha256 === conditionIdentity.factsSha256));
    const last = matching[0];
    const unseen = last ? related.filter(run => !last.seenResults.includes(run.resultSha256)) : [];
    const chosen = last && !unseen.length && applicable(last, current) ? last : undefined;
    const history = latestFirst(reviews.filter(r =>
      r.arcId === arc.arcId && r.visionCriterionId === visionCriterionId));
    const previous = history.find(r => r.reviewId !== chosen?.reviewId);
    const assessment = ledger.position.decisionId ? {
      decisionId: ledger.position.decisionId,
      verdict: ledger.position.verdict,
      summary: ledger.position.summary,
      ...("ownerDecision" in ledger.position && ledger.position.ownerDecision
        ? { ownerDecision: ledger.position.ownerDecision } : {}),
    } : null;
    let status: "pending" | "confirmed" | "retained" | "revoked" | "open" | "authority" | "stale" | "archived";
    let conclusion: ReviewSummary | null = null;
    let conclusionAbsentReason: string | null = null;
    if (current.archive) {
      status = "archived";
      conclusionAbsentReason = "Проектное условие архивировано; вывод не переносится на другой ISC.";
    } else if (chosen) {
      status = chosen.outcome === "confirm" ? "confirmed"
        : chosen.outcome === "retain" ? "retained"
        : chosen.outcome === "revoke" ? "revoked"
        : chosen.outcome;
      conclusion = summaryOf(chosen);
    } else if (unseen.length) {
      status = "pending";
      conclusionAbsentReason = `После сверки ${last.reviewId} появились новые наблюдения. Сопоставьте их с пробой.`;
    } else if (matching.length) {
      status = "stale";
      conclusionAbsentReason = `Сохранённый вывод ${matching[0].reviewId} не соответствует текущей редакции ISA или подтверждению.`;
    } else {
      status = "pending";
      if (!ledger.position.decisionId) conclusionAbsentReason = "Оценка арки ещё не записана.";
      else if (history[0] && history[0].factsSha256 !== factsSha256)
        conclusionAbsentReason = `Новые факты оценки ${ledger.position.decisionId} после сверки ${history[0].reviewId} не рассмотрены.`;
      else if (history[0] && history[0].conditionSha256 !== conditionSha256)
        conclusionAbsentReason = "Содержание условия или проба изменились относительно прежней сверки.";
      else if (!facts.length)
        conclusionAbsentReason = `В оценке ${ledger.position.decisionId} нет сосланных наблюдений по связанным локальным условиям.`;
      else conclusionAbsentReason = `Вывод по условию после оценки ${ledger.position.decisionId} ещё не записан.`;
    }
    const hasConclusion = conclusion !== null;
    const unresolved = status === "pending" || status === "stale" || status === "open" || status === "authority";
    const factReason = facts.length ? null : links.map(l => l.factReason).filter(Boolean).join(" ") ||
      (ledger.position.decisionId
        ? `В оценке ${ledger.position.decisionId} нет сосланных наблюдений по связанным локальным условиям.`
        : "Оценка арки ещё не записана.");
    return {
      visionCriterionId,
      links,
      original,
      current,
      originalRevision: { version: recorded.pinned.version, sha256: recorded.pinned.sha256, criterion: original },
      currentRevision: { version: recorded.current.version, sha256: recorded.current.sha256, criterion: current },
      probe: current.probe,
      threshold: current.probe.threshold,
      originalConfirmation: original.verification ?? null,
      confirmation: current.verification === undefined ? null : {
        text: current.verification,
        source: current.verificationSource ?? null,
      },
      assessment,
      facts,
      unseen,
      factReason,
      conditionSha256,
      factsSha256,
      status,
      hasConclusion,
      confirmed: current.verification !== undefined,
      unresolved,
      conclusion,
      conclusionAbsentReason,
      lineage: {
        cli: "arc-loop vision show --isc " + visionCriterionId,
        mcp: { name: "vision_show", arguments: { isc: visionCriterionId } },
      },
      ...(previous ? { previousReview: summaryOf(previous) } : {}),
    };
  }
  function reassessment(arcId: string) {
    const read = inquiry.arc({ arcId });
    if (read.schemaVersion !== 4 || !read.vision) return null;
    const arc = read as BoundArc;
    const compare = vision.compareArc(arc);
    if (compare.binding !== "recorded") return null;
    const ledger = outcomes.ledger(arcId);
    const reviews = allReviews();
    const ids: string[] = [];
    for (const link of arc.vision.contributions)
      if (!ids.includes(link.visionCriterionId)) ids.push(link.visionCriterionId);
    const items = ids.map(id => itemFor(arc, ledger, compare, reviews, id));
    const idsWith = (predicate: (item: typeof items[number]) => boolean) =>
      items.filter(predicate).map(item => item.visionCriterionId);
    return {
      arcId,
      assessment: ledger.position.decisionId ? {
        decisionId: ledger.position.decisionId, verdict: ledger.position.verdict,
        summary: ledger.position.summary,
      } : null,
      linkCount: arc.vision.contributions.length,
      distinctCount: items.length,
      pendingCriterionIds: idsWith(i => !i.hasConclusion && i.status !== "archived"),
      openCriterionIds: idsWith(i => i.status === "open"),
      authorityCriterionIds: idsWith(i => i.status === "authority"),
      staleCriterionIds: idsWith(i => i.status === "stale"),
      archivedCriterionIds: idsWith(i => i.status === "archived"),
      allConcluded: items.every(i => i.hasConclusion || i.status === "archived"),
      decisionsSincePin: vision.decisionsSince(arc.vision.version).decisions,
      items,
    };
  }
  function compareArc(arcId: string) {
    const read = inquiry.arc({ arcId });
    const compare = vision.compareArc(read);
    if (compare.binding !== "recorded") return compare;
    const state = reassessment(arcId);
    if (!state) return compare;
    const byCriterion = new Map(state.items.map(item => [item.visionCriterionId, item]));
    return {
      ...compare,
      contributions: compare.contributions.map(contribution => {
        const item = byCriterion.get(contribution.visionCriterionId)!;
        const link = item.links.find(candidate => candidate.arcCriterionId === contribution.arcCriterionId);
        if (!link) fail("MISSING_VISION_LINK", "MISSING_VISION_LINK:" + contribution.arcCriterionId);
        return {
          ...contribution,
          facts: link.facts,
          factReason: link.factReason,
          probe: item.probe,
          threshold: item.threshold,
          originalRevision: item.originalRevision,
          currentRevision: item.currentRevision,
          originalConfirmation: item.originalConfirmation,
          confirmation: item.confirmation,
          status: item.status,
          hasConclusion: item.hasConclusion,
          conclusion: item.conclusion,
          conclusionAbsentReason: item.conclusionAbsentReason,
        };
      }),
      distinct: state.items,
      decisionsSincePin: state.decisionsSincePin,
      reassessment: {
        assessment: state.assessment,
        linkCount: state.linkCount,
        distinctCount: state.distinctCount,
        pendingCriterionIds: state.pendingCriterionIds,
        openCriterionIds: state.openCriterionIds,
        authorityCriterionIds: state.authorityCriterionIds,
        staleCriterionIds: state.staleCriterionIds,
        archivedCriterionIds: state.archivedCriterionIds,
        allConcluded: state.allConcluded,
      },
    };
  }
  function nextReviewId(semantic: ReturnType<typeof semanticOf>): string {
    const h = createHash("sha256").update(bytes(semantic)).digest("hex");
    const base = Number.parseInt(h.slice(0, 8), 16) % 1_000_000;
    const existing = allReviews();
    for (let step = 0; step < 1_000_000; step++) {
      const id = "review-" + String((base + step) % 1_000_000).padStart(6, "0");
      const current = existing.find(r => r.reviewId === id);
      if (!current || sameSemantic(semanticOf(current), semantic)) return id;
    }
    return fail("NO_REVIEW_ID");
  }
  function persist(record: CriterionReview, semantic: ReturnType<typeof semanticOf>): CriterionReview {
    const path = [...parent, record.reviewId];
    try {
      store.reserve(path, "criterionReview", ["criterionReview.json"]);
      return store.put(path, "criterionReview", record);
    } catch (error) {
      const found = allReviews().find(r => sameSemantic(semanticOf(r), semantic));
      if (found) return found;
      throw error;
    }
  }
  function review(arcId: string, raw: unknown) {
    const input = decodeInput(raw);
    const read = inquiry.arc({ arcId });
    if (read.schemaVersion !== 4 || !read.vision) fail("NO_PROJECT_CRITERIA");
    const arc = read as BoundArc;
    if (!arc.vision.contributions.some(l => l.visionCriterionId === input.visionCriterionId))
      fail("UNLINKED_VISION_CRITERION", "UNLINKED_VISION_CRITERION:" + input.visionCriterionId);
    const ledger = outcomes.ledger(arcId);
    const latest = vision.show();
    const assessmentDecisionId = ledger.position.decisionId;
    if (!assessmentDecisionId) fail("NO_ARC_ASSESSMENT");
    if (input.decisionId !== undefined && input.decisionId !== assessmentDecisionId)
      fail("STALE_ASSESSMENT_DECISION", "STALE_ASSESSMENT_DECISION:" + assessmentDecisionId);
    const currentCriterion = latest.vision.criteria.find(c => c.id === input.visionCriterionId)
      ?? fail("UNKNOWN_VISION_CRITERION", "UNKNOWN_VISION_CRITERION:" + input.visionCriterionId);
    const base = vision.show(input.base.version);
    if (base.sha256 !== input.base.sha256) fail("VISION_BASE_MISMATCH");
    const baseCriterion = base.vision.criteria.find(c => c.id === input.visionCriterionId)
      ?? fail("UNKNOWN_VISION_CRITERION", "UNKNOWN_VISION_CRITERION:" + input.visionCriterionId);
    if (baseCriterion.archive) fail("VISION_CRITERION_ARCHIVED", "VISION_CRITERION_ARCHIVED:" + input.visionCriterionId);
    if (digest(conditionOf(baseCriterion)) !== digest(conditionOf(currentCriterion)))
      fail("VISION_CRITERION_CHANGED", "VISION_CRITERION_CHANGED:" + input.visionCriterionId);
    const { facts, related } = factsFor(arc, ledger, input.visionCriterionId);
    if (input.outcome === "confirm" && !facts.some(f => f.observation.outcome === "PASS"))
      fail("REVIEW_MISSING_POSITIVE_EVIDENCE", "REVIEW_MISSING_POSITIVE_EVIDENCE:" + input.visionCriterionId);
    const seenResults = related.map(r => r.resultSha256).sort();
    const conditionSha256 = digest(conditionOf(currentCriterion));
    const factsSha256 = digest(facts);
    const previousVerification = baseCriterion.verification;
    const semantic = semanticOf({
      arcId, visionCriterionId: input.visionCriterionId, conditionSha256, factsSha256, seenResults,
      outcome: input.outcome, reason: input.reason,
      ...(input.outcome === "confirm" ? { verification: input.verification! } : {}),
      ...(input.outcome === "retain" ? { previousVerification: previousVerification ?? fail("NO_EXISTING_CONFIRMATION") } : {}),
      ...(input.outcome === "open" ? { missing: input.missing!, continuation: input.continuation! } : {}),
      ...(input.outcome === "authority" ? { question: input.question! } : {}),
    });
    const existing = allReviews().find(r => sameSemantic(semanticOf(r), semantic));
    const before = latest;
    if (!existing) {
      if (input.outcome === "revoke" && baseCriterion.verification === undefined)
        fail("NO_EXISTING_CONFIRMATION");
      if (input.outcome === "retain" && baseCriterion.verification === undefined)
        fail("NO_EXISTING_CONFIRMATION");
      if (input.outcome === "confirm" || input.outcome === "revoke") {
        const reviewId = nextReviewId(semantic);
        const note = ` (review ${reviewId})`;
        const changed = vision.change({
          base: input.base,
          reason: input.reason + note,
          operation: input.outcome === "confirm"
            ? { kind: "confirm", id: input.visionCriterionId, verification: input.verification!,
                source: { kind: "criterionReview", reviewId, arcId, decisionId: assessmentDecisionId } }
            : { kind: "revoke", id: input.visionCriterionId },
        });
        const existingAfter = allReviews().find(r => sameSemantic(semanticOf(r), semantic));
        if (existingAfter) {
          const state = reassessment(arcId)!;
          return result(existingAfter, before, vision.show(), state, true);
        }
        const all = allReviews();
        const sequence = (all.reduce((max, r) => Math.max(max, r.sequence), 0)) + 1;
        const record = validate("criterionReview", {
          schemaVersion: 1, reviewId, sequence, arcId, decisionId: assessmentDecisionId,
          visionCriterionId: input.visionCriterionId, visionBase: input.base,
          conditionSha256, factsSha256, facts, seenResults,
          outcome: input.outcome, reason: input.reason,
          ...(input.outcome === "confirm" ? { verification: input.verification! } : {}),
        });
        const saved = persist(record, semantic);
        const state = reassessment(arcId)!;
        return result(saved, before, changed, state, saved.reviewId !== record.reviewId || existingAfter !== undefined);
      }
      if (input.base.version !== latest.vision.version || input.base.sha256 !== latest.sha256)
        fail("STALE_VISION_BASE", "STALE_VISION_BASE:" + latest.vision.version);
      if (latest.vision.criteria.find(c => c.id === input.visionCriterionId)?.archive)
        fail("VISION_CRITERION_ARCHIVED", "VISION_CRITERION_ARCHIVED:" + input.visionCriterionId);
      const reviewId = nextReviewId(semantic);
      const all = allReviews();
      const sequence = (all.reduce((max, r) => Math.max(max, r.sequence), 0)) + 1;
      const record = validate("criterionReview", {
        schemaVersion: 1, reviewId, sequence, arcId, decisionId: assessmentDecisionId,
        visionCriterionId: input.visionCriterionId, visionBase: input.base,
        conditionSha256, factsSha256, facts, seenResults,
        outcome: input.outcome, reason: input.reason,
        ...(input.outcome === "retain" ? { previousVerification: previousVerification! } : {}),
        ...(input.outcome === "open" ? { missing: input.missing!, continuation: input.continuation! } : {}),
        ...(input.outcome === "authority" ? { question: input.question! } : {}),
      });
      const saved = persist(record, semantic);
      const state = reassessment(arcId)!;
      return result(saved, before, before, state, false);
    }
    const after = vision.show();
    const state = reassessment(arcId)!;
    return result(existing, before, after, state, true);
  }
  function result(record: CriterionReview, before: ReturnType<typeof vision.show>,
    after: ReturnType<typeof vision.show>,
    reassessed: NonNullable<ReturnType<typeof reassessment>>, idempotent: boolean) {
    const inMilestone = (v: ReturnType<typeof vision.show>) =>
      v.vision.milestone.criteria.includes(record.visionCriterionId);
    const source = {
      reviewId: record.reviewId, arcId: record.arcId, decisionId: record.decisionId,
      visionCriterionId: record.visionCriterionId, outcome: record.outcome,
      path: `.arc-loop/${[...parent, record.reviewId, "criterionReview.json"].join("/")}`,
    };
    return {
      review: record,
      idempotent,
      visionChanged: before.vision.version !== after.vision.version,
      vision: {
        before: { version: before.vision.version, sha256: before.sha256,
          progress: before.progress, milestoneProgress: before.milestoneProgress },
        after: { version: after.vision.version, sha256: after.sha256,
          progress: after.progress, milestoneProgress: after.milestoneProgress },
        overall: { before: before.progress, after: after.progress },
        milestone: inMilestone(after)
          ? { name: after.vision.milestone.name, before: before.milestoneProgress, after: after.milestoneProgress }
          : null,
        source,
      },
      reassessment: reassessed,
    };
  }
  return { review, compareArc, reassessment, list: allReviews };
}
