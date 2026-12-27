import type { Store } from "../artifact-store/index.ts";
import { fail } from "../failure/index.ts";
import { bytes, checkId, digest, validate, type Arc, type Records } from "../records/index.ts";

import { applyChange, decodeChange } from "./change.ts";

export type Vision = Records["vision"];
const parent = ["vision", "versions"];
const location = (version: string) => [...parent, checkId("vision", version)];
const next = (n: number) => "vision-" + String(n).padStart(6, "0");
const assert = (ok: boolean, code: string, message = code) => { if (!ok) fail(code, message); };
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
      "IMMUTABLE_VISION_CRITERION", "IMMUTABLE_VISION_CRITERION:" + old.id);
    if (current) assert(current.verification !== undefined || current.verificationSource === undefined,
      "INVALID_VISION_VERIFICATION_SOURCE", "INVALID_VISION_VERIFICATION_SOURCE:" + old.id);
    if (old.archive) assert(same(old, current), "ARCHIVED_VISION_CRITERION", "ARCHIVED_VISION_CRITERION:" + old.id);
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
    const ids = store.ids(parent, "vision");
    for (const id of ids) {
      const path = location(id);
      // A directory reservation precedes the atomic record link. Only the empty
      // next trailing slot can be unpublished; never skip a gap or unknown data.
      if (!store.optional(path, "vision")) {
        assert(id === ids.at(-1) && id === next(values.length + 1),
          "MISSING_VISION_REVISION", "MISSING_VISION_REVISION:" + id);
        try { store.restrict(path, []); }
        catch (error) { if (!store.optional(path, "vision")) throw error; }
        if (!store.optional(path, "vision")) continue;
      }
      const value = store.read(path, "vision");
      assert(id === value.version, "VISION_PATH_MISMATCH");
      transition(value, values.at(-1));
      values.push(value);
    }
    return values;
  }
  function record(input:unknown) {
    const value=validate("vision",input);
    const values=history();
    const existing=values.find(v=>v.version===value.version);
    if(existing){assert(same(existing,value),"CONFLICT","CONFLICT:vision");return projection(existing);}
    const previous=values.at(-1);
    transition(value,previous);
    // Apply current admission only to new writes. Earlier snapshots, including
    // bootstrap imports, retain their historical verification claims.
    if (previous) {
      const priorIds = new Set(previous.criteria.map(c => c.id));
      for (const current of value.criteria)
        assert(priorIds.has(current.id) || (current.verification === undefined && current.verificationSource === undefined),
          "NEW_VISION_CRITERION_VERIFIED", "NEW_VISION_CRITERION_VERIFIED:" + current.id);
    }
    // Historical snapshots remain readable; new revocation must include an explicit reason.
    if(previous) for(const old of previous.criteria){
      const current=value.criteria.find(c=>c.id===old.id);
      if(old.verification!==undefined && current?.verification===undefined && !current?.archive)
        assert(value.decisions.some(d=>!previous.decisions.includes(d)&&d.startsWith("revoke "+old.id+": ")&&d.slice(("revoke "+old.id+": ").length).trim().length>0),"MISSING_REVOCATION_REASON", "MISSING_REVOCATION_REASON:"+old.id);
    }
    return projection(store.put(location(value.version),"vision",value));
  }
  return {
    change(input:unknown) {
      const change=decodeChange(input);
      const source=history().find(v=>v.version===change.base.version);
      if(!source || digest(source)!==change.base.sha256)fail("INVALID_VISION_PARENT");
      return record(applyChange(source,change));
    },
    compareArc(arc:Arc) {
      const arcId=arc.arcId;
      if(arc.schemaVersion!==4||!arc.vision)return {arcId,binding:"not-recorded" as const};
      const pin=arc.vision, values=history();
      const pinned=values.find(v=>v.version===pin.version);
      const latest=values.at(-1);
      if(!pinned||!latest||digest(pinned)!==pin.sha256)fail("VISION_PIN_MISMATCH");
      return {arcId,binding:"recorded" as const,pinned:{version:pinned.version,sha256:pin.sha256},
        current:{version:latest.version,sha256:digest(latest)},
        contributions:pin.contributions.map(link=>{
          const original=pinned.criteria.find(c=>c.id===link.visionCriterionId);
          const current=latest.criteria.find(c=>c.id===link.visionCriterionId);
          if(!original||original.archive||!current)fail("VISION_CRITERION_MISMATCH");
          return {...link,original,current,change:same(original,current)?"unchanged":current.archive?"archived":"verification-changed"};
        })};
    },
    show(version?: string) {
      if (version) checkId("vision", version);
      const values = history();
      const value = version ? values.find(v => v.version === version) : values.at(-1);
      if (!value) fail(version ? "UNKNOWN_VISION_VERSION" : "NO_VISION");
      return projection(value);
    },
    record,
  };
}
