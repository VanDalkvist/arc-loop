import test from "node:test";
import assert from "node:assert/strict";
import { chmodSync, cpSync, mkdtempSync, readFileSync, rmSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { openStore, type Store } from "../artifact-store/index.ts";
import { createInquiry } from "../inquiry/index.ts";
import { createArcOutcomes } from "./index.ts";
import { digest, validate, type Artifact, type Records } from "../records/index.ts";

const cli = fileURLToPath(new URL("../../composition/arc-loop.ts", import.meta.url));
const arcId = "arc-000001", loopId = "loop-000001", turnId = "turn-000001";
const ids = { arcId, loopId, turnId };
function fixture(t: {after: (fn: () => void) => void}) {
  const cwd = mkdtempSync(join(tmpdir(), "arc-outcome-"));
  t.after(() => rmSync(cwd, {force:true, recursive:true}));
  const store = openStore(cwd), inquiry = createInquiry(store, () => ({sourceSha256:"b".repeat(64)}), () => undefined);
  const api = createArcOutcomes(store, inquiry);
  const goal = "A subscriber can open the report from the project.";
  const checks = [
    {id:"check-0001", criterion:"The opened report displays today's figures."},
    {id:"check-0002", criterion:"An expired link cannot open a different subscriber's report."},
  ];
  const plan = () => inquiry.propose({schemaVersion:2, ...ids, goal, observation:"A request was accepted.",
    hypothesis:"Reading the report verifies delivery.", alternative:"Only the request was queued.",
    intervention:"Open the returned locator.", falsifier:"The report cannot be read.", checks});
  const declared = {schemaVersion:3, arcId, criteria:{kind:"declared",items:[
    {id:"ISC-1",criterion:"The subscriber reads the returned report from the project."},
    {id:"ISC-2",criterion:"Unrelated reports remain unavailable."},
  ]}};
  return {cwd, store, inquiry, api, goal, plan, checks, declared};
}

test("sensor: opening the project shows all promises; a SATISFIED run is not an arc outcome", t => {
  const {cwd, inquiry, api, goal, plan, checks, declared} = fixture(t);
  const read = () => {
    const proc = spawnSync(process.execPath,[cli],{cwd,encoding:"utf8"});
    assert.equal(proc.status,0,proc.stdout+proc.stderr);
    return JSON.parse(proc.stdout);
  };
  assert.deepEqual(read(), {arcs:[]});
  assert.deepEqual(readdirSync(cwd), []);
  inquiry.open(arcId,goal,declared.criteria.items); inquiry.open("arc-000002","A different independently useful outcome.",declared.criteria.items);
  inquiry.openLoop(ids,"Does a subscriber actually receive their report?"); plan();
  const key = {...ids,runId:"run-000001"};
  const a = inquiry.start(key,"disposable-subscriber","rev1");
  const receipt = inquiry.record({...a.observations,checks:checks.map(({id}) => ({
    id, outcome:"PASS", observed:"Read-back matched the prediction.",evidence:"fixture:subscriber-view",
  }))});
  assert.equal(receipt.status,"SATISFIED");
  // Exercise the PUBLIC, no-argv entry. Inspect neither private state nor ledger to infer success.
  const [first, second] = read().arcs;
  assert.equal(first.idealState,goal);
  assert.deepEqual(first.criteria,declared.criteria.items);
  assert.deepEqual(first.criteriaOrigin,{kind:"at-open"});
  assert.notDeepEqual(first.criteria,checks);
  assert.equal(first.position.verdict,"unknown");
  assert.match(first.position.summary,/не установлен/);
  assert.deepEqual(first.position.evidence,[]);
  assert.equal(second.arcId,"arc-000002");
  assert.equal(second.position.verdict,"unknown");
  const evidence = checks.map(({id},i)=>({...key,checkId:id,criterionId:"ISC-"+(i+1),resultSha256:digest(receipt)}));
  api.assess({schemaVersion:3,arcId,decisionId:"decision-000001",verdict:"reached",summary:"Both expectations observed.",evidence});
  assert.equal(read().arcs[0]?.position.verdict,"reached");
});

test("arc-local gate checks only cited evidence, never completion of unrelated work", t => {
  const {store, inquiry, api, goal, plan, checks} = fixture(t);
  store.put(["arcs",arcId],"arc",{schemaVersion:2,arcId,idealState:goal});
  inquiry.openLoop(ids,"Can the subscriber open it?");
  const {planSha256} = plan();
  const binding = {kind:"turn",loopId,turnId,planSha256,bindings:[
    {id:"ISC-1",checkId:"check-0001"},{id:"ISC-2",checkId:"check-0002"}]};
  store.put(["arcs",arcId],"arcCriteria",{schemaVersion:3,arcId,criteria:{...binding,kind:"turn"}});
  assert.deepEqual(api.overview(arcId).arcs[0]?.criteriaOrigin,{kind:"separately-bound-to-turn",loopId,turnId,planSha256});
  assert.deepEqual(api.overview(arcId).arcs[0]?.criteria.map(x=>x.criterion),checks.map(x=>x.criterion));
  const other = { ...ids,loopId:"loop-000002",runId:"run-000001" };
  inquiry.openLoop(other,"A separate unresolved investigation.");
  inquiry.propose({schemaVersion:2,...ids,loopId:other.loopId,goal,observation:"Initial.",
    hypothesis:"Independent.",alternative:"Unknown.",intervention:"Read.",falsifier:"Missing.",checks});
  inquiry.start(other,"unrelated","rev-open");
  const recordRun = (n: string, last: "NOT_RUN"|"PASS") => {
    const k={...ids,runId:n}, a=inquiry.start(k,"subscriber-view","rev-"+n);
    const r=inquiry.record({...a.observations,checks:[
      {id:checks[0]!.id,outcome:"PASS",observed:"Subscriber viewed the report.",evidence:"fixture:actual"},
      last==="PASS"? {id:checks[1]!.id,outcome:"PASS",observed:"Expired link exposes no other report.",evidence:"fixture:expired"} :
      {id:checks[1]!.id,outcome:"NOT_RUN",reason:"Expired link not tried."},
    ]});
    return checks.map(({id},i)=>({...k,checkId:id,criterionId:"ISC-"+(i+1),resultSha256:digest(r)}));
  };
  const partial=recordRun("run-000001","NOT_RUN"), all=recordRun("run-000002","PASS");
  const base={schemaVersion:3,arcId,decisionId:"decision-000001",summary:"Subscriber view and expired link inspected."};
  assert.throws(()=>api.assess({...base,verdict:"reached",evidence:partial}),/ARC_CRITERIA_NOT_EVIDENCED/);
  assert.throws(()=>api.assess({...base,verdict:"reached",evidence:[all[0]]}),/ARC_CRITERIA_NOT_EVIDENCED/);
  assert.throws(()=>api.assess({...base,verdict:"open",evidence:[{...all[0],resultSha256:"0".repeat(64)}]}),/ARC_EVIDENCE_RECEIPT_MISMATCH/);
  assert.throws(()=>api.assess({...base,verdict:"open",evidence:[{...all[0],checkId:"check-0999"}]}),/UNKNOWN_EVIDENCE_CHECK/);
  assert.throws(()=>api.assess({...base,verdict:"open",evidence:[{...all[0],criterionId:"ISC-42"}]}),/UNKNOWN_ARC_CRITERION/);
  const open = {...base,verdict:"open",summary:"Expired link not inspected yet.",evidence:partial};
  api.assess(open); api.assess(open);
  assert.throws(()=>api.assess({...open,summary:"Changed old decision."}),/CONFLICT/);
  assert.equal(api.overview(arcId).arcs[0]?.position.verdict,"open");
  assert.throws(()=>api.assess({...base,decisionId:"decision-000003",verdict:"reached",evidence:all}),/ARC_DECISION_OUT_OF_ORDER/);
  api.assess({...base,decisionId:"decision-000002",verdict:"reached",evidence:all});
  const position=api.overview(arcId).arcs[0]?.position;
  assert.equal(position?.verdict,"reached");
  assert.equal(position?.decisionId,"decision-000002"); assert.deepEqual(position?.evidence,all);
});

test("historical and retried judgements verify source integrity without applying a later admission gate", t => {
  const {cwd, store, inquiry, api, goal, plan, checks, declared} = fixture(t);
  store.put(["arcs",arcId],"arc",{schemaVersion:2,arcId,idealState:goal});
  inquiry.openLoop(ids,"Can the subscriber open it?"); plan();
  store.put(["arcs",arcId],"arcCriteria",{schemaVersion:3,arcId,criteria:{kind:"declared",items:[declared.criteria.items[0]!]}});
  assert.deepEqual(api.overview(arcId).arcs[0]?.criteriaOrigin,{kind:"separately-declared"});
  const recordRun = (runId: string) => {
    const k={...ids,runId}, started=inquiry.start(k,"fixture-admission-policy","rev-"+runId);
    const receipt=inquiry.record({...started.observations,checks:checks.map(({id}) => ({
      id,outcome:"PASS",observed:"Read-back matched the prediction.",evidence:"fixture:"+runId,
    }))});
    return {...k,checkId:checks[0]!.id,criterionId:"ISC-1",resultSha256:digest(receipt)};
  };
  const first=recordRun("run-000001"), second=recordRun("run-000002");
  const accepted={schemaVersion:3,arcId,decisionId:"decision-000001",verdict:"reached",summary:"One confirmed read-back.",evidence:[first]};
  assert.throws(()=>api.assess(accepted),/ARC_PLAN_NOT_EVIDENCED/);
  // Model the earlier admission policy explicitly, then read the sealed judgement under today's rules.
  const earlier=createArcOutcomes(store,inquiry,(_record,_criteria,facts)=>{
    assert.equal(facts[0].observation.outcome,"PASS");
  });
  assert.deepEqual(earlier.assess(accepted),accepted);
  assert.deepEqual(api.assess(accepted),accepted);
  const path=join(cwd,".arc-loop","arcs",arcId,"assessments",accepted.decisionId,"arcAssessment.json");
  const acceptedBytes=readFileSync(path);
  let calls=0;
  // Synthetic future policy: two distinct run identities must positively support each ISC.
  const stricter=createArcOutcomes(openStore(cwd),inquiry,(record,criteria,evidence) => {
    calls++;
    if (record.verdict !== "reached") return;
    for (const c of criteria) {
      const refs=evidence.filter(f => f.reference.criterionId === c.id && f.observation.outcome === "PASS")
        .map(f => [f.reference.arcId,f.reference.loopId,f.reference.turnId,f.reference.runId].join("/"));
      if (new Set(refs).size < 2) throw Error("ARC_TWO_INDEPENDENT_RECEIPTS_REQUIRED");
    }
  });
  assert.equal(stricter.overview(arcId).arcs[0]?.position.verdict,"reached");
  assert.deepEqual(stricter.assess(accepted),accepted);
  assert.equal(calls,0,"historical reads and exact retries must not make new admission decisions");
  assert.throws(()=>stricter.assess({...accepted,summary:"Rewrite history."}),/CONFLICT/);
  assert.throws(()=>stricter.assess({...accepted,decisionId:"decision-000002"}),/ARC_TWO_INDEPENDENT_RECEIPTS_REQUIRED/);
  assert.equal(calls,1);
  assert.deepEqual(readFileSync(path),acceptedBytes);
  // A deliberately corrupted copy of a historical reference is still rejected on read and retry.
  const damaged=join(cwd,"damaged"); cpSync(join(cwd,".arc-loop"),join(damaged,".arc-loop"),{recursive:true});
  const damagedPath=join(damaged,".arc-loop","arcs",arcId,"assessments",accepted.decisionId,"arcAssessment.json");
  chmodSync(damagedPath,0o600);
  writeFileSync(damagedPath,acceptedBytes.toString().replace(first.resultSha256,"0".repeat(64)));
  const damagedStore=openStore(damaged);
  const damagedInquiry=createInquiry(damagedStore,()=>({sourceSha256:"b".repeat(64)}),()=>undefined);
  const damagedApi=createArcOutcomes(damagedStore,damagedInquiry,()=>{assert.fail("damaged history cannot reach admission");});
  assert.throws(()=>damagedApi.overview(arcId),/ARC_EVIDENCE_RECEIPT_MISMATCH/);
  assert.throws(()=>damagedApi.assess(accepted),/ARC_EVIDENCE_RECEIPT_MISMATCH/);
  const newDecision={...accepted,decisionId:"decision-000002",summary:"Two confirmed read-backs.",evidence:[first,second]};
  assert.deepEqual(stricter.assess(newDecision),newDecision);
  assert.equal(calls,2);
  assert.equal(stricter.overview(arcId).arcs[0]?.position.decisionId,"decision-000002");
  assert.deepEqual(stricter.assess(accepted),accepted);
  assert.equal(calls,2);
  assert.deepEqual(readFileSync(path),acceptedBytes);
});

test("an older arc without separately recorded criteria does not reconstruct a promise from a plan", t => {
  const {store, inquiry, api, goal, plan} = fixture(t);
  store.put(["arcs",arcId],"arc",{schemaVersion:2,arcId,idealState:goal});
  inquiry.openLoop(ids,"A historical question."); plan();
  const view = api.overview(arcId).arcs[0]!;
  assert.deepEqual(view.criteria, []);
  assert.deepEqual(view.criteriaOrigin, {kind:"not-recorded"});
  assert.equal(view.position.verdict,"unknown");
  assert.throws(()=>api.assess({schemaVersion:3,arcId,decisionId:"decision-000001",verdict:"open",summary:"No criteria recorded.",evidence:[{...ids,runId:"run-000001",criterionId:"ISC-1",checkId:"check-0001",resultSha256:"0".repeat(64)}]}),/MISSING_ARC_CRITERIA/);
});

test("historical turn bindings are verified on read, including damaged or duplicate references", t => {
  for (const [label, expected] of [["digest",/ARC_CRITERIA_PLAN_MISMATCH/],["unknown",/UNKNOWN_CRITERION_CHECK/],["duplicate",/DUPLICATE_ARC_CRITERION/],["duplicate-check",/DUPLICATE_CHECK_BINDING/]] as const) {
    const {store,inquiry,api,goal,plan} = fixture(t);
    store.put(["arcs",arcId],"arc",{schemaVersion:2,arcId,idealState:goal});
    inquiry.openLoop(ids,"Historical question.");
    const {planSha256} = plan();
    const bindings = label==="unknown" ? [{id:"ISC-1",checkId:"check-0999"}]
      : label==="duplicate" ? [{id:"ISC-1",checkId:"check-0001"},{id:"ISC-1",checkId:"check-0002"}]
      : label==="duplicate-check" ? [{id:"ISC-1",checkId:"check-0001"},{id:"ISC-2",checkId:"check-0001"}]
      : [{id:"ISC-1",checkId:"check-0001"}];
    store.put(["arcs",arcId],"arcCriteria",{schemaVersion:3,arcId,criteria:{kind:"turn",loopId,turnId,planSha256:label==="digest"?"1".repeat(64):planSha256,bindings}});
    assert.throws(() => api.overview(arcId), expected);
  }
});

test("each assessment consumes the verified receipt once, not a separately reread observation", t => {
  const {store, inquiry, goal, plan, checks, declared} = fixture(t);
  const k = {...ids, runId:"run-000001"};
  inquiry.open(arcId, goal, declared.criteria.items);
  inquiry.openLoop(ids,"Can the recipient read the result?");
  plan();
  const a = inquiry.start(k,"fixture","negative");
  const negative = inquiry.record({...a.observations,checks:[
    { id:checks[0].id,outcome:"FAIL", observed:"No readable report.",evidence:"fixture:negative" },
    { id:checks[1].id,outcome:"PASS", observed:"Unrelated report not readable.",evidence:"fixture:private" },
  ]});
  const evidence = checks.map(({id:checkId},i)=>({...k,checkId,criterionId:"ISC-"+(i+1),resultSha256:digest(negative)}));
  const judgement = { schemaVersion:3, arcId, decisionId:"decision-000001", verdict:"reached", summary:"Both criteria support the result.", evidence };
  let reads = new Map<string,number>(), mode:"normal"|"repeated"|"first"|"fault" = "normal";
  const instrumented: Store = {...store,read<K extends Artifact>(parts: readonly string[],name:K): Records[K] {
    const path = [...parts,name].join("/");
    const count = (reads.get(path) ?? 0) + 1; reads.set(path,count);
    if (name === "observations" && mode === "fault") throw new Error("FIXTURE_READ_FAILED");
    const value = store.read(parts,name);
    if (name === "observations" && ((mode === "repeated" && count > 1) || mode === "first")) {
      const o = value as Records["observations"];
      return validate(name,{...o,checks:o.checks.map(check=>check.id===checks[0].id?{id:check.id,outcome:"PASS",observed:"Unverified second value.",evidence:"fixture:inconsistent-store"}:check)});
    }
    return value;
  }};
  for (const sourceSha of ["b".repeat(64),"c".repeat(64)]) {
    // The same current or historical receipt must stay negative even if a repeated
    // lookup would have returned other bytes. Normal local writers cannot do this.
    const reader = createInquiry(instrumented,()=>({sourceSha256:sourceSha}),()=>undefined);
    const api = createArcOutcomes(instrumented,reader);
    for (const kind of ["normal","repeated"] as const) {
      mode=kind;reads=new Map();
      assert.throws(()=>api.assess(judgement),/ARC_CRITERIA_NOT_EVIDENCED/);
      assert.equal(reads.size,6);
      for (const [filename,count] of reads) {
        assert.equal(count,filename.endsWith("/arc") ? 2 : 1,filename);
      }
    }
    // A later operation must revalidate rather than serve an earlier success.
    mode="first";reads=new Map();
    assert.throws(()=>api.assess(judgement),/RESULT_MISMATCH/);
    mode="fault";reads=new Map();
    assert.throws(()=>api.assess(judgement),/FIXTURE_READ_FAILED/);
    assert.equal(store.ids(["arcs",arcId,"assessments"],"decision").length,0);
  }
  // Another independent run may support the first criterion with a genuinely positive fact.
  const second = {...ids,runId:"run-000002"};
  const a2=inquiry.start(second,"fixture","positive");
  const positive=inquiry.record({...a2.observations,checks:checks.map(({id})=>({id,outcome:"PASS", observed:"Matched.",evidence:"fixture:positive"}))});
  const secondRef={...second,checkId:checks[0].id,criterionId:"ISC-1",resultSha256:digest(positive)};
  const order=[evidence[1],secondRef,evidence[0]];
  // Supply mixed A,B,A references with distinct criterion bindings. Preserving sequence is
  // important to the independent admission function, and each receipt is verified again.
  mode="normal";reads=new Map();
  let validated: string[]=[];
  const mixed=createArcOutcomes(instrumented,createInquiry(instrumented,()=>({sourceSha256:"b".repeat(64)}),()=>undefined),(_record,_criteria,facts)=>{
    validated=facts.map(f=>f.reference.runId+"/"+f.reference.checkId);
    assert.deepEqual(facts.map(f=>f.observation.outcome),["PASS","PASS","FAIL"]);
  });
  const result=mixed.assess({...judgement,verdict:"open",evidence:order});
  assert.equal(result.verdict,"open");
  assert.deepEqual(validated,order.map(f=>f.runId+"/"+f.checkId));
  for (const suffix of ["assignment","observations","result"]) {
    assert.equal([...reads].filter(([key])=>key.endsWith("/"+suffix)).length,2);
    assert.ok([...reads].filter(([key])=>key.endsWith("/"+suffix)).every(([,n])=>n===1));
  }
});

test("no joint witness from two failed samples; separate predictions can each supply their own witness", t => {
  const {inquiry, api} = fixture(t);
  const goal = "One rendering shows 100 EUR";
  inquiry.open(arcId, goal, [{id:"ISC-1",criterion:goal}]);
  function predict(loopId: string, names: string[]) {
    const turn = {...ids, loopId};
    const checks = names.map((criterion,i)=>({id:`check-000${i+1}`,criterion}));
    inquiry.openLoop(turn, names.join(" and ") + "?");
    inquiry.propose({schemaVersion:2,...turn,goal,observation:"Unseen",hypothesis:"Displayed",
      alternative:"Incorrect",intervention:"Read",falsifier:"Mismatch",checks});
    return (n:number, observed:string, outcomes:string[])=>{
      const key = {...turn, runId:`run-00000${n}`};
      const run = inquiry.start(key,"invoice","r1",{sample:String(n)});
      const receipt = inquiry.record({...run.observations,checks:checks.map(({id},i)=>({
        id,observed,outcome:outcomes[i],evidence:`fixture:${n}`}))});
      return checks.map(({id})=>({...key,checkId:id,criterionId:"ISC-1",resultSha256:digest(receipt)}));
    };
  }
  const sample=predict(loopId,["Amount 100","Currency EUR"]);
  const a=sample(1,"100 USD",["PASS","FAIL"]), b=sample(2,"90 EUR",["FAIL","PASS"]);
  const decision={schemaVersion:3,arcId,decisionId:"decision-000001",summary:"One rendering",verdict:"reached"};
  assert.throws(()=>api.assess({...decision,evidence:[a[0],b[1]]}),/ARC_PLAN_NOT_EVIDENCED.*run-000001.*check-0002/);
  assert.equal(api.ledger(arcId).position.verdict,"unknown");
  const c=sample(3,"100 EUR",["PASS","PASS"]);
  const extra=predict("loop-000002",["Receipt belongs to the intended recipient"])(1,"Recipient verified",["PASS"]);
  assert.equal(api.assess({...decision,evidence:[...c,...extra]}).verdict,"reached");
});
