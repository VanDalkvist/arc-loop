import type { Store } from "../artifact-store/index.ts";
import { fail } from "../failure/index.ts";
import { bytes, checkId, digest, validate, type ArcVisionBinding, type Records } from "../records/index.ts";

import { applyChange, decodeChange } from "./change.ts";
import { noVisionGuidance, existingIsaGuidance } from "../isa-guidance/index.ts";

export type Vision = Records["vision"];
export type VisionCriterion = Vision["criteria"][number];
const parent = ["vision", "versions"];
const location = (version: string) => [...parent, checkId("vision", version)];
const next = (n: number) => "vision-" + String(n).padStart(6, "0");
const assert = (ok: boolean, code: string, message = code) => { if (!ok) fail(code, message); };
const same = (a: unknown, b: unknown) => bytes(a) === bytes(b);
const decisionAddress = /^(vision-[0-9]{6})\/decisions\/(0|[1-9][0-9]*)$/u;
const criterionKeys = ["criterion", "probe", "verification", "verificationSource", "archive"] as const;
function changedFields(before: VisionCriterion, after: VisionCriterion) {
  return criterionKeys.filter(key => !same((before as Record<string, unknown>)[key], (after as Record<string, unknown>)[key]));
}
function assertDecisionHistory(values: readonly Vision[]) {
  let previous: readonly string[] = [];
  for (const value of values) {
    if (value.decisions.length < previous.length ||
        value.decisions.slice(0, previous.length).some((text, index) => text !== previous[index]))
      fail("VISION_DECISION_HISTORY_MISMATCH", "VISION_DECISION_HISTORY_MISMATCH:" + value.version);
    previous = value.decisions;
  }
}
function changeKind(before: VisionCriterion, after: VisionCriterion, fields: readonly string[]) {
  const condition = fields.some(f => f === "criterion" || f === "probe");
  const verification = fields.some(f => f === "verification" || f === "verificationSource");
  const archive = fields.includes("archive");
  if ([condition, verification, archive].filter(Boolean).length > 1) return "mixed" as const;
  if (condition) return "condition-changed" as const;
  if (archive) return "archived" as const;
  if (verification) return before.verification !== undefined && after.verification === undefined
    ? "verification-revoked" as const : before.verification === undefined
      ? "verification-added" as const : "verification-changed" as const;
  return "other-changed" as const;
}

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
  function lineage(isc: string) {
    if (!/^ISC-[1-9][0-9]*$/u.test(isc)) fail("INVALID_VISION_ISC");
    const values = history();
    const snapshots = values.flatMap(value => {
      const criterion = value.criteria.find(c => c.id === isc);
      return criterion ? [{ version: value.version, sha256: digest(value), criterion }] : [];
    });
    if (!snapshots.length) fail("UNKNOWN_VISION_ISC", "UNKNOWN_VISION_ISC:" + isc);
    const first = snapshots[0]!;
    const current = snapshots.at(-1)!;
    const changes: {
      version: string; sha256: string;
      kind: "condition-changed" | "archived" | "verification-added" | "verification-changed" |
        "verification-revoked" | "other-changed" | "mixed";
      fields: string[]; before: VisionCriterion; after: VisionCriterion;
    }[] = [];
    let previous = first;
    let unchanged = 0;
    for (const snapshot of snapshots.slice(1)) {
      const fields = changedFields(previous.criterion, snapshot.criterion);
      if (!fields.length) { unchanged++; continue; }
      changes.push({ version: snapshot.version, sha256: snapshot.sha256,
        kind: changeKind(previous.criterion, snapshot.criterion, fields), fields,
        before: previous.criterion, after: snapshot.criterion });
      previous = snapshot;
    }
    const archive = current.criterion.archive ?? null;
    const verification = current.criterion.verification ?? null;
    return {
      isc,
      status: archive ? "archived" as const : "active" as const,
      first,
      current,
      editions: { total: snapshots.length, unchanged, changed: changes.length },
      changes,
      confirmation: {
        recorded: verification !== null,
        verification,
        source: current.criterion.verificationSource ?? null,
      },
      archive,
      provenance: {
        motive: null,
        author: null,
        globalConfirmation: verification,
        note: "Vision records contain no structured motive or author for a criterion. Absence is reported as null; it is not inferred from decisions, comments, Git or local arc outcomes.",
      },
      source: {
        cli: "arc-loop vision show --isc " + isc,
        mcp: { name: "vision_show", arguments: { isc } },
      },
    };
  }
  function decisionsSince(version: string) {
    const values = history();
    const index = values.findIndex(v => v.version === version);
    if (index < 0) fail("UNKNOWN_VISION_VERSION", "UNKNOWN_VISION_VERSION:" + version);
    assertDecisionHistory(values);
    let previous = values[index]!.decisions;
    const decisions: { address: string; version: string; versionSha256: string; index: number; text: string }[] = [];
    for (const value of values.slice(index + 1)) {
      for (let i = previous.length; i < value.decisions.length; i++)
        decisions.push({ address: `${value.version}/decisions/${i}`, version: value.version,
          versionSha256: digest(value), index: i, text: value.decisions[i]! });
      previous = value.decisions;
    }
    return { pinned: { version, sha256: digest(values[index]!) }, decisions };
  }
  function decision(address: string) {
    const match = decisionAddress.exec(address);
    if (!match) fail("INVALID_VISION_DECISION_ADDRESS", "INVALID_VISION_DECISION_ADDRESS:" + address);
    const version = match[1]!, index = Number(match[2]);
    const values = history();
    assertDecisionHistory(values);
    const at = values.findIndex(v => v.version === version);
    if (at < 0) fail("UNKNOWN_VISION_VERSION", "UNKNOWN_VISION_VERSION:" + version);
    const value = values[at]!, text = value.decisions[index];
    if (text === undefined) fail("UNKNOWN_VISION_DECISION", "UNKNOWN_VISION_DECISION:" + address);
    const earliest = values.find(v => v.decisions.length > index && v.decisions[index] === text) ?? value;
    const firstIndex = values.indexOf(earliest);
    return {
      address,
      version: value.version,
      versionSha256: digest(value),
      index,
      text,
      canonical: `${earliest.version}/decisions/${index}`,
      firstVersion: earliest.version,
      firstVersionSha256: digest(earliest),
      introducedAfter: firstIndex > 0 ? {
        version: values[firstIndex - 1]!.version,
        sha256: digest(values[firstIndex - 1]!),
        decisionsCount: values[firstIndex - 1]!.decisions.length,
      } : null,
      source: {
        cli: "arc-loop vision show --decision " + address,
        mcp: { name: "vision_show", arguments: { decision: address } },
      },
    };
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
    compareArc(arc: { readonly arcId: string; readonly vision?: ArcVisionBinding }) {
      const arcId=arc.arcId;
      if(!arc.vision)return {arcId,binding:"not-recorded" as const};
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
      if (!value) {
        if (version) fail("UNKNOWN_VISION_VERSION",
          `UNKNOWN_VISION_VERSION: ${version} is not a recorded ISA snapshot. Read the current ISA with "arc-loop vision show" and use its exact version; do not recreate an existing ISA.`,
          existingIsaGuidance("Reading an ISA snapshot"));
        fail("NO_VISION",
          "NO_VISION: no project ISA is recorded. An arc is part of one ISA vision: creating or continuing an arc requires a current ISA and explicit contributions to its active criteria. Base the first ISA on the already working product and a known task; an authorized owner or delegate records it with \"arc-loop vision record --payload <vision>\" (input shape: \"arc-loop vision record --schema --json\"). Arc Loop does not create an ISA automatically and does not invent the owner's ISA.",
          noVisionGuidance("Creating or continuing an arc"));
      }
      return projection(value);
    },
    lineage,
    decisionsSince,
    decision,
    record,
  };
}
