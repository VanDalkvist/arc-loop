import type { Store } from "../artifact-store/index.ts";
import type { Inquiry } from "../inquiry/index.ts";
import {
  checkId,
  digest,
  validate,
  type ArcKey,
  type Lesson,
} from "../records/index.ts";

const root = (arcId: string) => ["arcs", checkId("arc", arcId), "memory"];
const path = (arcId: string, id: string) => [
  ...root(arcId),
  checkId("lesson", id),
];
// Source-backed, attributed interpretation. A passing run creates no lesson on its own.
export function createMemory(
  store: Store,
  source: Pick<Inquiry, "arc" | "verify" | "readReceipt">,
) {
  function evidence(l: Lesson) {
    if (digest(source.verify(l)) !== l.resultSha256)
      throw Error("LESSON_SOURCE_MISMATCH");
  }
  function read(arcId: string, lessonId: string) {
    const p = path(arcId, lessonId);
    store.restrict(p, ["lesson.json"]);
    const l = store.read(p, "lesson");
    if (l.arcId !== arcId || l.lessonId !== lessonId)
      throw Error("LESSON_MISMATCH");
    const { result, state } = source.readReceipt(l);
    if (digest(result) !== l.resultSha256) throw Error("LESSON_SOURCE_MISMATCH");
    return { ...l, sourceState: state };
  }
  function add(input: unknown) {
    const l = validate("lesson", input);
    evidence(l);
    if (l.supersedes) {
      if (l.supersedes === l.lessonId) throw Error("SELF_SUPERSESSION");
      read(l.arcId, l.supersedes);
    }
    const destination = path(l.arcId, l.lessonId);
    store.reserve(destination, "lesson", ["lesson.json"]);
    return store.put(destination, "lesson", l);
  }
  function list(k: ArcKey) {
    source.arc(k);
    const lessons = store
      .ids(root(k.arcId), "lesson")
      .map((id) => read(k.arcId, id));
    const replacements = new Map<string, string[]>();
    const names = new Set(lessons.map((l) => l.lessonId));
    for (const l of lessons) {
      if (!l.supersedes) continue;
      if (!names.has(l.supersedes) || l.supersedes === l.lessonId)
        throw Error("MISSING_OR_INVALID_PRIOR_LESSON");
      replacements.set(l.supersedes, [
        ...(replacements.get(l.supersedes) ?? []),
        l.lessonId,
      ]);
    }
    return {
      arcId: k.arcId,
      entries: lessons.map((lesson) => ({
        ...lesson,
        supersededBy: replacements.get(lesson.lessonId) ?? [],
      })),
    };
  }
  return { add, list };
}
