const moments = ["planning", "tool-choice", "deviation", "handover", "assessment"];
const stop = new Set(["the", "and", "for", "with", "that", "this", "from", "are", "was", "were", "not", "but", "you", "your", "its", "into", "when", "then", "than", "also", "have", "has", "had", "will", "would", "could", "should"]);
const words = value => new Set(String(value ?? "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(word => word.length >= 3 && !stop.has(word)));

// Deterministic candidate selection over the core-owned compact index. The
// agent judges applicability; this guide never applies, edits or certifies a lesson.
const fail = (code, message = code) => { const error = new Error(message); error.code = code; throw error; };
export function guide(input = {}, context = {}) {
  if (!context || typeof context.readLessons !== "function") fail("LESSONS_PORT_UNAVAILABLE");
  const { moment, situation } = input ?? {};
  if (moment !== undefined && !moments.includes(moment)) fail("INVALID_LESSON_MOMENT");
  const index = context.readLessons(moment ? { moment } : {});
  const query = words(situation);
  const entries = index?.entries ?? [];
  const candidates = entries.map(entry => {
    const terms = words([entry.heading, entry.appliesWhen, ...(entry.moments ?? [])].join(" "));
    return { ...entry, matchedTerms: [...query].filter(term => terms.has(term)) };
  });
  return {
    scope: "candidate-lessons-not-transfer-decision",
    moment: moment ?? null,
    situation: situation ?? null,
    total: index?.total ?? candidates.length,
    matched: candidates.length,
    matchedByLiteralTerms: candidates.filter(entry => entry.matchedTerms.length).map(entry => entry.id),
    candidates,
    omissions: index?.omissions ?? null,
    reading: index?.detail ?? null,
    questions: [
      "Which concrete decision in the current work would this lesson change, or which condition of appliesWhen fails here and forbids transfer?",
      "A similar symptom does not prove the same mechanism: compare the source and reconsideration condition before repeating the earlier choice.",
      "If a lesson informs the turn, cite its id in the plan's lessonRefs; if you reject it, name the condition that forbids transfer. Reference alone proves no transfer."
    ],
    boundary: "Candidate selection uses only declared moments and literal word overlap with headings and conditions; it is not a semantic verdict, does not apply or edit lessons, cannot certify ISC-5 transfer and grants no authority. Open a candidate with memory show <id> for its statement, source and reconsideration condition."
  };
}
