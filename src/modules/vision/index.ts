import type { Store } from "../artifact-store/index.ts";
import { bytes, checkId, digest, validate, type Records } from "../records/index.ts";

export type Vision = Records["vision"];
const parent = ["vision", "versions"];
const location = (version: string) => [...parent, checkId("vision", version)];
const next = (n: number) => "vision-" + String(n).padStart(6, "0");
const assert = (ok: boolean, reason: string) => { if (!ok) throw Error(reason); };
const same = (a: unknown, b: unknown) => bytes(a) === bytes(b);

function transition(value: Vision, previous?: Vision) {
  const criteria = new Map(value.criteria.map(c => [c.id, c]));
  assert(criteria.size === value.criteria.length, "DUPLICATE_VISION_CRITERION");
  assert(value.milestone.criteria.every(id => criteria.has(id) && !criteria.get(id)!.archive),
    "INVALID_MILESTONE_CRITERION");
  if (!previous) {
    assert(value.version === next(1) && !value.previous, "INVALID_VISION_ORIGIN");
    return;
  }
  assert(value.version === next(Number(previous.version.slice(7)) + 1)
    && same(value.previous, { version: previous.version, sha256: digest(previous) }),
    "INVALID_VISION_PARENT");
  for (const old of previous.criteria) {
    const current = criteria.get(old.id);
    assert(!!current && old.criterion === current.criterion && same(old.probe, current.probe),
      "IMMUTABLE_VISION_CRITERION:" + old.id);
    if (old.archive) assert(same(old, current), "ARCHIVED_VISION_CRITERION:" + old.id);
  }
}
function projection(vision: Vision) {
  const active = vision.criteria.filter(c => !c.archive);
  const milestone = active.filter(c => vision.milestone.criteria.includes(c.id));
  const progress = (items: typeof active) => ({
    reached: items.filter(c => c.verification !== undefined).length, total: items.length,
  });
  return { vision, sha256: digest(vision), progress: progress(active), milestoneProgress: progress(milestone) };
}
export function createVision(store: Store) {
  function history() {
    const values: Vision[] = [];
    for (const id of store.ids(parent, "vision")) {
      const value = store.read(location(id), "vision");
      assert(id === value.version, "VISION_PATH_MISMATCH");
      transition(value, values.at(-1));
      values.push(value);
    }
    return values;
  }
  return {
    show(version?: string) {
      if (version) checkId("vision", version);
      const values = history();
      const value = version ? values.find(v => v.version === version) : values.at(-1);
      if (!value) throw Error(version ? "UNKNOWN_VISION_VERSION" : "NO_VISION");
      return projection(value);
    },
    record(input: unknown) {
      const value = validate("vision", input);
      const values = history();
      const existing = values.find(v => v.version === value.version);
      if (existing) {
        assert(same(existing, value), "CONFLICT:vision");
        return projection(existing);
      }
      transition(value, values.at(-1));
      return projection(store.put(location(value.version), "vision", value));
    },
  };
}
