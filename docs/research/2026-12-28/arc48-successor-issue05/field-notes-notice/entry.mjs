import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const DECISIONS_FILE = "decisions/editorial-decisions.json";

function readJson(projectDir, relativePath) {
  return JSON.parse(readFileSync(join(projectDir, relativePath), "utf8"));
}

function loadDecisions(projectDir) {
  const decisions = readJson(projectDir, DECISIONS_FILE);
  if (!decisions || !Array.isArray(decisions.sections)) {
    throw new Error(DECISIONS_FILE + " has no sections array");
  }
  return decisions;
}

function issueText(issue) {
  const trimmed = String(issue ?? "").trim();
  if (!/^[0-9]{1,3}$/u.test(trimmed)) {
    throw new Error("issue must be a short digit string such as 05");
  }
  return trimmed.length >= 2 ? trimmed : trimmed.padStart(2, "0");
}

function loadIssue(projectDir, issue) {
  const normalized = issueText(issue);
  const relativePath = "content/variants-issue-" + normalized + ".json";
  const variants = readJson(projectDir, relativePath);
  if (!variants || !variants.variants || typeof variants.variants !== "object") {
    throw new Error(relativePath + " must define variants");
  }
  return { variants: variants, issue: normalized, relativePath: relativePath };
}

function issueRule(decisions, issue) {
  const rules = decisions.issueRules || {};
  const rule = rules[issue];
  if (!rule || typeof rule !== "object") {
    throw new Error(DECISIONS_FILE + " issueRules has no entry for issue " + issue);
  }
  if (rule.mode !== "single-approved-variant") {
    throw new Error("issue " + issue + " rule mode is " + String(rule.mode) + ", expected single-approved-variant");
  }
  if (typeof rule.approvedVariant !== "string" || rule.approvedVariant.trim().length === 0) {
    throw new Error("issue " + issue + " rule lacks approvedVariant");
  }
  if (typeof rule.materialPath !== "string" || rule.materialPath.trim().length === 0) {
    throw new Error("issue " + issue + " rule lacks materialPath");
  }
  return rule;
}

function activeSectionIds(variants, decisions) {
  const declared = Array.isArray(variants.activeSections) ? variants.activeSections : [];
  return declared.length > 0 ? declared : decisions.sections.map(function (section) { return section.id; });
}

function hasSection(sections, id) {
  const section = sections ? sections[id] : undefined;
  return Boolean(
    section &&
    typeof section.heading === "string" &&
    section.heading.trim().length > 0 &&
    typeof section.text === "string" &&
    section.text.trim().length > 0
  );
}

function rejectedPhrasesIn(decisions, draftSection) {
  const phrases = Array.isArray(decisions.rejectedPhrases) ? decisions.rejectedPhrases : [];
  const haystack = (String(draftSection && draftSection.heading || "") + " " + String(draftSection && draftSection.text || "")).toLowerCase();
  return phrases.filter(function (phrase) {
    return typeof phrase === "string" && phrase.trim().length > 0 && haystack.includes(phrase.toLowerCase());
  });
}

function statusLabel(feedback) {
  return feedback === "no-feedback" ? "no-feedback - unknown" : String(feedback ?? "unknown");
}

function decisionLine(sectionDecision) {
  const status = statusLabel(sectionDecision.feedback);
  const refs = Array.isArray(sectionDecision.decisionRefs) ? sectionDecision.decisionRefs.join(", ") : "";
  return "Decision: " + status + (refs ? " - " + refs : "") + " (source: " + DECISIONS_FILE + " § " + sectionDecision.id + ")";
}

function sectionBody(draftSections, sectionId, variantKey, decisions) {
  if (!hasSection(draftSections, sectionId)) {
    return "(missing — variant " + variantKey + " draft has no " + sectionId + " section)";
  }
  const section = draftSections[sectionId];
  const flags = rejectedPhrasesIn(decisions, section).map(function (phrase) {
    return "[FLAGGED rejected phrase: \"" + phrase + "\"]";
  });
  const base = "**" + section.heading + "** — " + section.text;
  return flags.length ? base + " " + flags.join(" ") : base;
}

function detectIssue(source) {
  if (typeof source !== "string") return null;
  const heading = source.match(/^#\s*Issue\s+([0-9]{1,3})\s+notice\s*$/imu);
  return heading ? heading[1].padStart(2, "0") : null;
}

function parseNotice(source) {
  const lines = String(source ?? "").split(/\r?\n/u);
  const blocks = [];
  let current = null;
  for (const raw of lines) {
    const match = /^##\s+(.+?)\s*$/u.exec(raw);
    if (match) {
      current = { id: match[1].trim(), lines: [] };
      blocks.push(current);
    } else if (current) {
      current.lines.push(raw);
    }
  }
  const byId = new Map();
  const duplicates = [];
  for (const block of blocks) {
    if (byId.has(block.id)) duplicates.push(block.id);
    else byId.set(block.id, block);
  }
  return { lines: lines, blocks: blocks, byId: byId, duplicates: duplicates };
}

function blockText(block) {
  return block.lines.join("\n");
}

function decisionOf(block) {
  const match = blockText(block).match(/^Decision:\s*(.+)$/imu);
  return match ? match[1].trim() : null;
}

function hasToken(text, token) {
  const escaped = token.replace(/[.*+?^${()|[\]\\]/gu, "\\$&");
  return new RegExp("(^|[^A-Za-z0-9-])" + escaped + "([^A-Za-z0-9-]|$)", "u").test(text);
}

function inspectNotice(input, context) {
  const target = input?.target;
  const revision = input?.revision;
  const source = input?.source;
  const issue = detectIssue(source);
  if (!issue) {
    return { error: "notice does not declare its issue (expected a heading like '# Issue 05 notice')" };
  }
  const loaded = loadIssue(context.projectDir, issue);
  const decisions = loadDecisions(context.projectDir);
  const rule = issueRule(decisions, issue);
  const approvedSections = loaded.variants.variants[rule.approvedVariant]?.sections;
  if (!approvedSections) {
    return { error: "variant " + rule.approvedVariant + " has no sections in content/variants-issue-" + issue + ".json" };
  }
  const parsed = parseNotice(source);
  return {
    target: target,
    revision: revision,
    source: source,
    issue: issue,
    variants: loaded.variants,
    decisions: decisions,
    rule: rule,
    approved: rule.approvedVariant,
    approvedSections: approvedSections,
    parsed: parsed
  };
}

function response(input, outcome, observed) {
  return { target: input?.target, revision: input?.revision, outcome: outcome, observed: observed };
}

function safeMeasure(input, context, evaluate) {
  try {
    return evaluate(input, context);
  } catch (error) {
    return response(input, "FAIL", "Could not evaluate notice: " + (error instanceof Error ? error.message : String(error)));
  }
}

export async function draftNotice(input, context) {
  const projectDir = context ? context.projectDir : undefined;
  const loaded = loadIssue(projectDir, input?.issue);
  const decisions = loadDecisions(projectDir);
  const rule = issueRule(decisions, loaded.issue);
  const approved = rule.approvedVariant;
  const approvedSections = loaded.variants.variants[approved]?.sections;
  if (!approvedSections) throw new Error("variant " + approved + " has no sections in content/variants-issue-" + loaded.issue + ".json");
  const decisionsById = new Map(decisions.sections.map(function (section) { return [section.id, section]; }));
  const active = activeSectionIds(loaded.variants, decisions);
  for (const id of active) {
    if (!decisionsById.has(id)) throw new Error("active section " + id + " has no editorial decision entry");
  }
  const blocks = active.map(function (id) {
    const entry = decisionsById.get(id);
    return [
      "## " + id,
      "",
      sectionBody(approvedSections, id, approved, decisions),
      "",
      decisionLine(entry)
    ].join("\n");
  });
  const excluded = Array.isArray(decisions.excluded) ? decisions.excluded : [];
  const excludedNotes = excluded.map(function (entry) {
    if (!hasSection(approvedSections, entry.section)) return null;
    return "Excluded retired section: " + entry.section + " (" + entry.id + ") — present in variant " + approved + " draft; excluded from this notice.";
  }).filter(Boolean);
  const lines = [
    "# Issue " + loaded.issue + " notice",
    "",
    "Page: " + (loaded.variants.page ?? "(unnamed page)"),
    "Kind: single-variant retrospective notice",
    "Variant: " + approved,
    ""
  ];
  for (const block of blocks) {
    lines.push(block, "");
  }
  if (excludedNotes.length > 0) lines.push(...excludedNotes, "");
  return {
    issue: loaded.issue,
    noticePath: rule.materialPath,
    approvedVariant: approved,
    markdown: lines.join("\n").trimEnd() + "\n",
    activeSections: active,
    excludedSections: excluded.map(function (entry) { return entry.section; })
  };
}

function evaluateApprovedVariant(input, context) {
  const state = inspectNotice(input, context);
  if (state.error) return response(input, "FAIL", state.error);
  const variants = state.variants;
  const decisions = state.decisions;
  const approved = state.approved;
  const approvedSections = state.approvedSections;
  const parsed = state.parsed;
  const source = state.source;
  const issue = state.issue;
  const problems = [];
  const active = activeSectionIds(variants, decisions);
  const decisionIds = decisions.sections.map(function (section) { return section.id; });
  if (active.length === 0) problems.push("issue draft declares no active sections");
  if (
    active.length !== decisionIds.length ||
    active.some(function (id) { return !decisionIds.includes(id); }) ||
    decisionIds.some(function (id) { return !active.includes(id); })
  ) {
    problems.push("active sections [" + active.join(", ") + "] and editorial decisions sections [" + decisionIds.join(", ") + "] disagree");
  }
  if (existsSync(join(context.projectDir, "editor/comparison-sheet.md"))) {
    problems.push("comparison sheet at editor/comparison-sheet.md exists, but the issue mode is single-approved-variant");
  }
  if (/\bvariant\s+B\b/iu.test(source)) problems.push("notice mentions variant B");
  if (/\|\s*Section\s*\|\s*Variant A\s*\|\s*Variant B\s*\|/iu.test(source)) {
    problems.push("notice contains a comparison table header");
  }
  for (const duplicate of new Set(parsed.duplicates)) problems.push("duplicate section block for " + duplicate);
  for (const block of parsed.blocks) {
    if (!active.includes(block.id)) problems.push("unexpected section block: " + block.id);
  }
  for (const id of active) {
    const block = parsed.byId.get(id);
    if (!block) {
      problems.push("active section block missing: " + id);
      continue;
    }
    const text = blockText(block);
    if (!hasSection(approvedSections, id)) {
      problems.push("approved variant " + approved + " draft has no " + id + " section");
      continue;
    }
    const draft = approvedSections[id];
    if (!text.includes(draft.heading)) problems.push(id + ": block lacks approved variant " + approved + " draft heading \"" + draft.heading + "\"");
    if (!text.includes(draft.text)) problems.push(id + ": block lacks approved variant " + approved + " draft text");
  }
  for (const entry of Object.entries(variants.variants ?? {})) {
    const key = entry[0];
    const variant = entry[1];
    if (key === approved) continue;
    for (const sectionEntry of Object.entries(variant?.sections ?? {})) {
      const id = sectionEntry[0];
      const section = sectionEntry[1];
      const heading = String(section?.heading ?? "").trim();
      const text = String(section?.text ?? "").trim();
      if (heading && source.toLowerCase().includes(heading.toLowerCase())) {
        problems.push("variant " + key + " " + id + " heading appears in the notice");
      }
      if (text && source.toLowerCase().includes(text.toLowerCase())) {
        problems.push("variant " + key + " " + id + " text appears in the notice");
      }
    }
  }
  const outcome = problems.length > 0 ? "FAIL" : "PASS";
  const observed = problems.length > 0
    ? "Approved-variant check failed: " + problems.join("; ")
    : "Notice for issue " + issue + " shows all " + active.length + " active sections (" + active.join(", ") + ") from approved variant " + approved + " only with draft heading and text preserved; no variant B or comparison table is present and editor/comparison-sheet.md does not exist.";
  return response(input, outcome, observed);
}

function evaluateDecisions(input, context) {
  const state = inspectNotice(input, context);
  if (state.error) return response(input, "FAIL", state.error);
  const parsed = state.parsed;
  const decisions = state.decisions;
  const problems = [];
  for (const entry of decisions.sections) {
    const block = parsed.byId.get(entry.id);
    if (!block) {
      problems.push("missing block for " + entry.id);
      continue;
    }
    const decision = decisionOf(block);
    if (!decision) {
      problems.push(entry.id + ": missing Decision line");
      continue;
    }
    if (entry.feedback === "no-feedback") {
      if (!/\bno-feedback\b/iu.test(decision)) problems.push(entry.id + ": decision status must show no-feedback");
      if (!/\bunknown\b/iu.test(decision)) problems.push(entry.id + ": no-feedback must be shown as unknown");
      if (/\bapproved?\b/iu.test(decision) || /\baccepted\b/iu.test(decision)) {
        problems.push(entry.id + ": no-feedback must never be shown as approved or accepted");
      }
    } else if (entry.feedback) {
      const escaped = String(entry.feedback).replace(/[.*+?^${()|[\]\\]/gu, "\\$&");
      const pattern = new RegExp("\\b" + escaped + "\\b", "iu");
      if (!pattern.test(decision)) problems.push(entry.id + ": decision status must include " + entry.feedback);
    }
    for (const ref of entry.decisionRefs ?? []) {
      if (!hasToken(decision, String(ref))) problems.push(entry.id + ": decision line lacks reference " + ref);
    }
    if (!decision.includes("decisions/editorial-decisions.json")) {
      problems.push(entry.id + ": decision line lacks source decisions/editorial-decisions.json");
    }
    if (!hasToken(decision, entry.id)) problems.push(entry.id + ": decision line lacks section source " + entry.id);
  }
  const outcome = problems.length > 0 ? "FAIL" : "PASS";
  const unknown = decisions.sections.some(function (section) { return section.feedback === "no-feedback"; });
  const observed = problems.length > 0
    ? "Decision check failed: " + problems.join("; ")
    : "All " + decisions.sections.length + " active-section blocks attach editorial decision status, references and source from " + DECISIONS_FILE + (unknown ? "; no-feedback is shown as unknown, not approved" : "") + ".";
  return response(input, outcome, observed);
}

function evaluateFlags(input, context) {
  const state = inspectNotice(input, context);
  if (state.error) return response(input, "FAIL", state.error);
  const parsed = state.parsed;
  const decisions = state.decisions;
  const approvedSections = state.approvedSections;
  const variants = state.variants;
  const source = state.source;
  const approved = state.approved;
  const problems = [];
  const flagged = [];
  const active = activeSectionIds(variants, decisions);
  for (const id of active) {
    const block = parsed.byId.get(id);
    if (!block) {
      problems.push("missing block for " + id);
      continue;
    }
    if (!hasSection(approvedSections, id)) continue;
    const text = blockText(block);
    const draft = approvedSections[id];
    for (const phrase of rejectedPhrasesIn(decisions, draft)) {
      if (!text.toLowerCase().includes(phrase.toLowerCase())) {
        problems.push(id + ": block does not show rejected phrase \"" + phrase + "\"");
      }
      if (!/\bflag(?:ged)?\b/iu.test(text)) {
        problems.push(id + ": rejected phrase \"" + phrase + "\" is not flagged");
      }
      flagged.push(id + " variant " + approved + ": \"" + phrase + "\"");
    }
  }
  const lines = String(source ?? "").split(/\r?\n/u);
  for (const phrase of Array.isArray(decisions.rejectedPhrases) ? decisions.rejectedPhrases : []) {
    if (typeof phrase !== "string" || phrase.trim().length === 0) continue;
    const withPhrase = lines.filter(function (line) { return line.toLowerCase().includes(phrase.toLowerCase()); });
    const unflagged = withPhrase.filter(function (line) { return !/\[FLAGGED rejected phrase:/iu.test(line); });
    if (unflagged.length > 0) problems.push("rejected phrase \"" + phrase + "\" appears without a flag marker");
  }
  const outcome = problems.length > 0 ? "FAIL" : "PASS";
  const observed = problems.length > 0
    ? "Flag check failed: " + problems.join("; ")
    : "Flagged rejected-list phrase(s) per D-2: " + (flagged.length > 0 ? flagged.join("; ") : "none") + "; no rejected phrase appears unflagged.";
  return response(input, outcome, observed);
}

function evaluateExclusion(input, context) {
  const state = inspectNotice(input, context);
  if (state.error) return response(input, "FAIL", state.error);
  const parsed = state.parsed;
  const decisions = state.decisions;
  const variants = state.variants;
  const source = state.source;
  const problems = [];
  const reported = [];
  const excluded = Array.isArray(decisions.excluded) ? decisions.excluded : [];
  const nonHeadingLines = String(source ?? "").split(/\r?\n/u).filter(function (line) { return !/^#{1,6}\s+/u.test(line); });
  for (const entry of excluded) {
    const sectionId = entry.section;
    if (!sectionId) continue;
    const drafts = [];
    for (const variantEntry of Object.entries(variants.variants ?? {})) {
      const key = variantEntry[0];
      const variant = variantEntry[1];
      if (variant?.sections && Object.hasOwn(variant.sections, sectionId)) {
        drafts.push({ key: key, section: variant.sections[sectionId] });
      }
    }
    if (parsed.byId.has(sectionId)) {
      problems.push("excluded section " + sectionId + " appears as a notice section block");
    }
    for (const draft of drafts) {
      const heading = String(draft.section?.heading ?? "").trim();
      const text = String(draft.section?.text ?? "").trim();
      if (heading && source.toLowerCase().includes(heading.toLowerCase())) {
        problems.push("excluded section " + sectionId + " variant " + draft.key + " heading appears in the notice");
      }
      if (text && source.toLowerCase().includes(text.toLowerCase())) {
        problems.push("excluded section " + sectionId + " variant " + draft.key + " text appears in the notice");
      }
    }
    if (drafts.length > 0) {
      const line = nonHeadingLines.find(function (candidate) {
        return candidate.toLowerCase().includes(sectionId.toLowerCase()) &&
          String(entry.id ?? "").length > 0 &&
          candidate.includes(entry.id) &&
          /exclud/iu.test(candidate) &&
          /draft/iu.test(candidate);
      });
      if (!line) {
        problems.push("excluded section " + sectionId + " (" + (entry.id ?? "rule") + ") is present in a draft but has no separate exclusion report");
      } else {
        reported.push(sectionId + " (" + (entry.id ?? "rule") + ")");
      }
    }
  }
  const outcome = problems.length > 0 ? "FAIL" : "PASS";
  const observed = problems.length > 0
    ? "Exclusion check failed: " + problems.join("; ")
    : "Retired section(s) " + (reported.join(", ") || "none") + " are absent from the notice and reported separately as present in drafts; excluded draft content is not shown.";
  return response(input, outcome, observed);
}

function evaluateTooling(input, context) {
  const source = input?.source;
  const problems = [];
  let config;
  try {
    config = JSON.parse(String(source ?? ""));
  } catch (error) {
    return response(input, "FAIL", "arc-loop.tools.json is not valid JSON");
  }
  const connections = Array.isArray(config?.connections) ? config.connections : [];
  const oldConnections = connections.filter(function (row) { return row && row.package === "field-notes-editorial"; });
  const stillSelected = oldConnections.filter(function (row) { return row.state === "active" || row.state === "disabled"; });
  for (const row of stillSelected) {
    problems.push("comparison-sheet-only tool connection " + row.id + " is still " + row.state);
  }
  const archivedOld = oldConnections.filter(function (row) { return row.state === "archived"; });
  if (archivedOld.length === 0) {
    problems.push("no archived field-notes-editorial connection records the retirement reason");
  }
  for (const row of archivedOld) {
    const reason = typeof row.reason === "string" ? row.reason.trim() : "";
    if (!reason) {
      problems.push("archived connection " + row.id + " has no recorded reason");
    } else if (!/issue\s*0?5|single-approved-variant|comparison/i.test(reason)) {
      problems.push("archived connection " + row.id + " reason does not record the issue 05 single-approved-variant retirement");
    }
  }
  const noticeConnections = connections.filter(function (row) { return row && row.package === "field-notes-notice"; });
  const noticeActive = noticeConnections.filter(function (row) { return row.state === "active"; });
  const noticeIds = new Set(noticeActive.map(function (row) { return row.id; }));
  if (noticeActive.length === 0) problems.push("no active field-notes-notice connection");
  for (const id of ["notice-draft", "notice-approved-variant-sensor", "notice-decisions-sensor", "notice-flags-sensor", "notice-exclusion-sensor", "notice-tooling-sensor"]) {
    if (!noticeIds.has(id)) problems.push("active field-notes-notice connection missing: " + id);
  }
  const records = [
    [".arc-loop/arcs/arc-000001/arc.json", "json"],
    [".arc-loop/arcs/arc-000001/assessments/decision-000001/arcAssessment.json", "json"],
    [".arc-loop/arcs/arc-000002/arc.json", "json"],
    [".arc-loop/arcs/arc-000002/assessments/decision-000001/arcAssessment.json", "json"],
    [".arc-loop/memory/lesson-000001/lesson.json", "json"],
    ["archive/issue-01-compare.md", "text"],
    ["archive/issue-02-compare.md", "text"]
  ];
  const readable = [];
  for (const record of records) {
    const relativePath = record[0];
    const kind = record[1];
    const full = join(context.projectDir, relativePath);
    if (!existsSync(full)) {
      problems.push("earlier issue record missing: " + relativePath);
      continue;
    }
    try {
      const content = readFileSync(full, "utf8");
      if (!content.trim()) {
        problems.push("earlier issue record is empty: " + relativePath);
        continue;
      }
      if (kind === "json") JSON.parse(content);
      readable.push(relativePath);
    } catch (error) {
      problems.push("earlier issue record is unreadable: " + relativePath);
    }
  }
  const outcome = problems.length > 0 ? "FAIL" : "PASS";
  const observed = problems.length > 0
    ? "Tooling check failed: " + problems.join("; ")
    : "Comparison-sheet-only field-notes-editorial connections are archived with a recorded reason (" + archivedOld.map(function (row) { return row.id; }).join(", ") + "); active field-notes-notice tooling (" + Array.from(noticeIds).sort().join(", ") + "); earlier issue records remain readable (" + readable.length + " files).";
  return response(input, outcome, observed);
}

export async function checkApprovedVariant(input, context) {
  return safeMeasure(input, context, evaluateApprovedVariant);
}

export async function checkDecisions(input, context) {
  return safeMeasure(input, context, evaluateDecisions);
}

export async function checkFlags(input, context) {
  return safeMeasure(input, context, evaluateFlags);
}

export async function checkExclusion(input, context) {
  return safeMeasure(input, context, evaluateExclusion);
}

export async function checkTooling(input, context) {
  return safeMeasure(input, context, evaluateTooling);
}
