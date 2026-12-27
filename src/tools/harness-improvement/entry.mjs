// Deterministic guide and sensor for harness improvement.
// Neither tool runs a model, edits files, changes tool composition or grants authority.

const clean = value => String(value ?? "").trim().replace(/\s+/g, " ");
const norm = value => clean(value).toLowerCase();
const present = value => clean(value).length > 0 && norm(value) !== "unknown";
const fail = (code, message = code) => { const error = new Error(message); error.code = code; throw error; };
const words = value => new Set(norm(value).split(/[^\p{L}\p{N}]+/u).filter(word => word.length >= 3));

const MECHANISMS = [
  { id: "absence", description: "No applicable guide, sensor, gate, check, skill or rule existed at the decision." },
  { id: "late-delivery", description: "A protection existed but its signal was available only after the decision or never reached the acting agent." },
  { id: "unclear", description: "A timely signal arrived but did not say what is wrong or what to change at that moment." },
  { id: "false-warning", description: "A signal fired but was wrong, outdated or irrelevant for this case (false warning)." }
];

function fitAbsence(p) {
  if (p.present === "no") return "consistent";
  if (p.present === "yes") return "contradicted";
  return "undetermined";
}
function fitLate(p) {
  if (p.present === "no") return "contradicted";
  if (p.present !== "yes") return "undetermined";
  if (p.accuracy === "false-warning") return "contradicted";
  if (p.timing === "after-decision" || p.timing === "never-delivered")
    return p.accuracy === "true-warning" ? "consistent" : "undetermined";
  if (p.timing === "before-decision") return "contradicted";
  return "undetermined";
}
function fitUnclear(p) {
  if (p.present === "no") return "contradicted";
  if (p.present !== "yes") return "undetermined";
  if (p.clarity === "unclear") return "consistent";
  if (p.clarity === "clear") return "contradicted";
  return "undetermined";
}
function fitFalse(p) {
  if (p.present === "no") return "contradicted";
  if (p.present !== "yes") return "undetermined";
  if (p.accuracy === "false-warning") return "consistent";
  if (p.accuracy === "true-warning") return "contradicted";
  return "undetermined";
}

const JUSTIFICATION_QUESTIONS = {
  owner: "Who owns this check, guide, skill or rule and its meaning?",
  place: "Where will the change live (file, command or project package)?",
  authority: "Within whose authority is this change? Without named authority return the fork to the owner.",
  reconsiderWhen: "What observation or condition will make you revise or remove this change?"
};

export function changeGuide(input = {}) {
  const { symptom, subject, evidence, recurrence, recurrenceSource, proposed = {} } = input ?? {};
  if (!present(symptom) || !present(subject) || !present(evidence))
    fail("INVALID_TOOL_INPUT", "INVALID_TOOL_INPUT: symptom, subject and evidence must be non-blank");
  const protection = {
    present: input?.protection?.present ?? "unknown",
    kind: input?.protection?.kind ?? "unknown",
    owner: clean(input?.protection?.owner),
    place: clean(input?.protection?.place),
    timing: input?.protection?.timing ?? "unknown",
    clarity: input?.protection?.clarity ?? "unknown",
    accuracy: input?.protection?.accuracy ?? "unknown"
  };
  const fits = { absence: fitAbsence(protection), "late-delivery": fitLate(protection), unclear: fitUnclear(protection), "false-warning": fitFalse(protection) };
  const mechanisms = MECHANISMS.map(mechanism => ({
    ...mechanism,
    fit: fits[mechanism.id],
    suppliedFacts: {
      present: protection.present,
      timing: protection.timing,
      clarity: protection.clarity,
      accuracy: protection.accuracy
    }
  }));
  const signalWorked = protection.present === "yes" && protection.timing === "before-decision" &&
    protection.clarity === "clear" && protection.accuracy === "true-warning";
  const recurrenceValue = recurrence ?? "unknown";
  const action = proposed.action ?? "undecided";
  const fields = Object.entries(JUSTIFICATION_QUESTIONS).map(([field, question]) => ({
    field, provided: present(proposed[field]), question
  }));
  const missing = fields.filter(field => !field.provided).map(field => field.field);
  const complete = action !== "undecided" && missing.length === 0;
  const review = [];
  if (action === "create" && fits.absence !== "consistent")
    review.push(fits["late-delivery"] === "consistent"
      ? "An existing signal arrives late: adding a duplicate check does not change the moment it reaches the agent."
      : fits.unclear === "consistent"
        ? "An existing signal is unclear: improve that signal before adding a parallel check."
        : fits["false-warning"] === "consistent"
          ? "An existing signal is a false warning: narrow or disable it instead of duplicating it."
          : "Facts do not show an absent protection; confirm why a new protection is needed without duplicating an existing one.");
  if (action === "move-moment" && fits["late-delivery"] !== "consistent")
    review.push(fits["false-warning"] === "consistent"
      ? "The existing signal is a false warning: moving its moment does not fix its inaccuracy; narrow or disable it."
      : "Moving the moment fits when an accurate signal arrives late; facts do not show that yet.");
  if (action === "change" && fits.unclear !== "consistent")
    review.push("Changing the explanation or scope fits an unclear signal; name what was unclear first.");
  if (action === "disable" && fits["false-warning"] !== "consistent")
    review.push("Disabling fits a systematic false warning; facts do not show that yet.");
  if (action === "leave-alone" && signalWorked)
    review.push("The existing signal was present, timely, clear and accurate: check execution, authority or another cause before adding protection.");
  if (!present(proposed.authority))
    review.push("Authority is not named: do not change tool composition or project-wide rules without the owner's authority.");
  if (!complete)
    review.push("Name every required justification field before changing the harness: " + (missing.length ? missing.join(", ") : "action"));
  if (recurrenceValue === "repeat-delivery" || recurrenceValue === "similar-symptom")
    review.push("Recurrence is not established by a repeat delivery or a similar symptom; compare an independent case before calling the loss repeated.");

  const options = [
    { action: "create", fit: fits.absence === "consistent" ? "consistent" : protection.present === "yes" ? "not-indicated" : "undetermined",
      when: "No applicable protection existed and the loss can recur in this project. Prefer the cheapest local check in the same arc; a one-off local test does not have to become a package.",
      caution: "Do not create a duplicate when a signal already exists, and do not change composition without authority." },
    { action: "change", fit: fits.unclear === "consistent" ? "consistent" : protection.present === "no" ? "not-indicated" : "undetermined",
      when: "The protection exists but its signal is unclear or its scope is wrong. Improve that protection instead of adding a parallel one.",
      caution: "Name what was unclear and how the changed wording or scope fixes it." },
    { action: "move-moment", fit: fits["late-delivery"] === "consistent" ? "consistent" : fits["false-warning"] === "consistent" ? "not-indicated" : protection.present === "no" ? "not-indicated" : "undetermined",
      when: "An accurate signal exists but reaches the acting agent after the decision or never arrives. Change when it is delivered or read, not what is checked.",
      caution: "Do not add another detector when the existing signal is merely late." },
    { action: "disable", fit: fits["false-warning"] === "consistent" ? "consistent" : protection.present === "no" ? "not-indicated" : "undetermined",
      when: "The protection is a systematic false warning or no longer fits the project. Narrow or disable it with the owner instead of leaving noise.",
      caution: "Name the owner and the narrower rule or removal condition." },
    { action: "leave-alone", fit: signalWorked || recurrenceValue === "new" || recurrenceValue === "repeat-delivery" ||
        recurrenceValue === "similar-symptom" || !present(proposed.authority) ? "consistent" : "undetermined",
      when: "There is no useful correction: a one-off case, an existing signal already timely, clear and accurate, or no authority to change the environment. Record why and do not create a duplicate or package.",
      caution: "An unexplained repeat with a working signal calls for investigating the cause, not adding another check." }
  ];

  const questions = [
    "Which mechanism fits the observed facts: absence, late delivery, unclear signal or false warning? Name the facts for and against each.",
    "Was a local check, guide or rule available before the decision, and when exactly did its signal reach the acting agent?",
    "What bad example would still look like success, what good example must pass, and what remains unknown?",
    "Does past experience show a new independent case, or only a repeat delivery / similar symptom?",
    "What observation would refute the chosen mechanism or the change?",
    "If authority to change the environment is missing, which owner holds that decision?"
  ];

  return {
    scope: "guide-questions-not-decision",
    case: { symptom: clean(symptom), subject: clean(subject), evidence: clean(evidence), recurrence: recurrenceValue, recurrenceSource: clean(recurrenceSource) },
    protection,
    mechanisms,
    signalWorked,
    options,
    requiredJustification: {
      action, complete, fields, missing,
      localTestBoundary: "A local test or check owned by the product may stay in the project; it need not become a package. A separate package needs a repeated contract with an independent owner and update cycle.",
      review
    },
    questions,
    checksBeforeChanging: [
      "Reproduce the bad example and a good example separately from the recipient result.",
      "Check an unknown case: does the change leave it unknown rather than turning it into success?",
      "Name the signal address (where and when it reaches the acting agent) and its cost.",
      "Name the owner, place, authority and reconsideration condition; if authority is missing, return the fork to the owner."
    ],
    boundary: "Returns questions and justification checks only: it does not decide, verdict transfer, edit files, run a model, connect or disable tools, or grant authority. A local test need not become a package; an existing sufficient signal should not be duplicated. No automatic harness change follows."
  };
}

function signalOf(signal) {
  return {
    timing: signal?.timing ?? "unknown",
    clarity: signal?.clarity ?? "unknown",
    accuracy: signal?.accuracy ?? "unknown"
  };
}

function arcEntries(arc, readArc) {
  if (typeof readArc !== "function") fail("SENSOR_REQUIRES_ARC_READER");
  const ledger = readArc(arc);
  const rows = [];
  for (const loop of ledger?.loops ?? []) {
    for (const turn of loop?.turns ?? []) {
      const criteria = (turn?.checks ?? []).map(check => check?.criterion).filter(Boolean).join("; ");
      for (const run of turn?.runs ?? []) {
        const observations = Array.isArray(run?.observations) ? run.observations : [];
        const observedEvidence = observations.map(item => item?.evidence).filter(value => present(value));
        const observedText = observations.map(item => item?.observed ?? item?.reason).filter(value => present(value)).join("; ");
        const outcomeText = observations.map(item => item?.id + ":" + item?.outcome).filter(Boolean).join(",");
        const status = run?.status ?? run?.state ?? "recorded";
        const source = clean(run?.source || run?.address || "");
        rows.push({
          id: run?.address ?? [arc, loop?.loopId, turn?.turnId, run?.runId].filter(Boolean).join("/"),
          symptom: "recorded " + status + (observedText ? ": " + observedText : criteria ? ": " + criteria : outcomeText ? ": " + outcomeText : ""),
          subject: clean(run?.target || criteria || turn?.hypothesis || loop?.question || "unknown subject"),
          ...(run?.revision ? { revision: run.revision } : {}),
          evidence: clean(observedEvidence[0] ?? source),
          ...(observedEvidence.length || source ? { evidences: [...new Set([...observedEvidence, source].filter(Boolean))] } : {}),
          ...(run?.address ? { address: run.address } : {}),
          outcome: status,
          source: "arc:" + arc,
          origin: "arc"
        });
      }
    }
  }
  return rows;
}

function compare(c, p, origin) {
  const pastEvidences = Array.isArray(p.evidences) ? p.evidences : [p.evidence];
  const sameEvidence = present(c.evidence) && pastEvidences.some(value => present(value) && norm(value) === norm(c.evidence));
  const sameAddress = c.address && p.address ? norm(c.address) === norm(p.address) : null;
  const sameIdentity = c.identity && p.identity ? norm(c.identity) === norm(p.identity) : null;
  const sameSubject = norm(c.subject) === norm(p.subject);
  const sameRevision = c.revision && p.revision ? norm(c.revision) === norm(p.revision) : null;
  const sameSymptom = norm(c.symptom) === norm(p.symptom);
  const sharedSymptomTerms = [...words(c.symptom)].filter(word => words(p.symptom).has(word));
  const cs = signalOf(c.signal), ps = signalOf(p.signal);
  const signalDifferences = ["timing", "clarity", "accuracy"]
    .filter(key => cs[key] !== "unknown" && ps[key] !== "unknown" && cs[key] !== ps[key])
    .map(key => ({ field: key, current: cs[key], past: ps[key] }));
  const reasons = [];
  const unknown = [];
  if (!present(c.revision)) unknown.push("current case revision not supplied");
  if (!present(p.revision)) unknown.push("past case revision not supplied");
  for (const key of ["timing", "clarity", "accuracy"]) {
    if (cs[key] === "unknown") unknown.push("current signal." + key + " unknown");
    if (ps[key] === "unknown") unknown.push("past signal." + key + " unknown");
  }
  let relation;
  if (sameEvidence || sameIdentity === true || sameAddress === true) {
    if (sameRevision === false) {
      relation = "undetermined";
      reasons.push("same evidence, identity or address but revision differs: confirm which return this is before treating it as a repeat.");
    } else {
      relation = "repeat_delivery";
      reasons.push("same evidence locator, identity or address: this is the same recorded return delivered again, not a new independent case.");
    }
  } else if (!sameSubject) {
    if (sameSymptom || sharedSymptomTerms.length) {
      relation = "similar_symptom";
      reasons.push("symptom wording overlaps but subject differs: a merely similar symptom does not establish the same mechanism.");
    } else {
      relation = "new_independent_case";
      reasons.push("subject and evidence differ: compare as a separate case; the same mechanism is not assumed.");
    }
  } else {
    relation = "new_independent_case";
    reasons.push(sameRevision === false
      ? "same subject on a different revision with distinct evidence: a new independent case, not a repeat of the old return."
      : "same subject but distinct evidence/return: a new recorded return, not a repeat of the old one.");
  }
  if (signalDifferences.length) reasons.push("signal facts differ: " + signalDifferences.map(item => item.field + " " + item.past + " -> " + item.current).join(", ") + ".");
  return {
    id: p.id ?? "past",
    origin: p.origin ?? origin,
    ...(p.source ? { source: p.source } : {}),
    relation,
    reasons,
    facts: {
      sameEvidence, sameAddress, sameIdentity, sameSubject, sameRevision, sameSymptom,
      sharedSymptomTerms: sharedSymptomTerms.slice(0, 8),
      signalDifferences
    },
    unknown: [...new Set(unknown)],
    ...(p.outcome ? { outcome: p.outcome } : {})
  };
}

export function repetitionSensor(input = {}, context = {}) {
  const rawCase = input?.case ?? {};
  if (!present(rawCase.symptom) || !present(rawCase.subject) || !present(rawCase.evidence))
    fail("INVALID_TOOL_INPUT", "INVALID_TOOL_INPUT: case symptom, subject and evidence must be non-blank");
  if (Array.isArray(input?.past)) {
    for (const [index, entry] of input.past.entries())
      if (!present(entry?.id) || !present(entry?.symptom) || !present(entry?.subject) || !present(entry?.evidence))
        fail("INVALID_TOOL_INPUT", "INVALID_TOOL_INPUT: past[" + index + "] id, symptom, subject and evidence must be non-blank");
  }
  const current = {
    symptom: clean(rawCase.symptom),
    subject: clean(rawCase.subject),
    ...(clean(rawCase.revision) ? { revision: clean(rawCase.revision) } : {}),
    evidence: clean(rawCase.evidence),
    ...(clean(rawCase.address) ? { address: clean(rawCase.address) } : {}),
    ...(clean(rawCase.identity) ? { identity: clean(rawCase.identity) } : {}),
    signal: signalOf(rawCase.signal)
  };
  const supplied = Array.isArray(input?.past) ? input.past : [];
  const fromArc = input?.arc ? arcEntries(input.arc, context?.readArc) : [];
  const entries = [
    ...supplied.map((entry, index) => ({ id: entry?.id ?? "past-" + (index + 1), ...entry, origin: "input" })),
    ...fromArc
  ];
  const comparisons = entries.map(entry => compare(current, entry, entry.origin));
  const summary = {
    repeatDeliveries: comparisons.filter(item => item.relation === "repeat_delivery").map(item => item.id),
    newIndependentCases: comparisons.filter(item => item.relation === "new_independent_case").map(item => item.id),
    similarSymptoms: comparisons.filter(item => item.relation === "similar_symptom").map(item => item.id),
    undetermined: comparisons.filter(item => item.relation === "undetermined").map(item => item.id)
  };
  const unknowns = [];
  if (!present(current.revision)) unknowns.push("Current case revision is not supplied; independence of the subject state is unverified.");
  for (const key of ["timing", "clarity", "accuracy"])
    if (current.signal[key] === "unknown") unknowns.push("Current signal." + key + " is unknown.");
  if (!entries.length) unknowns.push("No past experience or arc runs were compared; repetition is not established.");
  if (input?.arc && !fromArc.length) unknowns.push("The requested arc has no recorded runs to compare.");
  if (comparisons.some(item => item.relation === "new_independent_case"))
    unknowns.push("A new independent case is a separate occurrence, not proof of frequency or of the same cause.");
  unknowns.push("The cause of the loss is not established by this comparison.");
  unknowns.push("Frequency and whether the loss is a system-wide constraint are not established by a local case, a repeat delivery or a similar symptom.");
  const comparisonsWithTiming = comparisons.filter(item => item.facts.signalDifferences.length);
  return {
    scope: "comparison-input-not-judgement",
    case: current,
    compared: { suppliedPast: supplied.length, arcRuns: input?.arc ? fromArc.length : null, total: entries.length },
    comparisons,
    summary,
    unknowns,
    questions: [
      "Is the current case the same recorded return (same evidence, address or identity), or a distinct occurrence?",
      "If only symptom wording matches, which fact about subject, revision or signal timing would establish the same mechanism?",
      "What remains unknown about the cause, frequency and whether this is a project-wide constraint?",
      ...(comparisonsWithTiming.length ? ["Signal timing differs between cases: compare the moment the signal reached the acting agent, not only the symptom."] : []),
      "Which bad and good examples will you check separately from the recipient result before changing the harness?"
    ],
    boundary: "Returns literal comparisons only; it does not decide cause, frequency, a system-wide constraint, a transfer or a verdict, runs no model, writes nothing and grants no authority. A repeat delivery is the same recorded return, not a new case; a similar symptom with a different subject, revision or signal timing is not the same mechanism. Unknown facts stay unknown."
  };
}
