// Node 26. Run `node scripts/acceptance/actions.mjs /absolute/path/to/arc-loop-x.tgz /path/to/archived/.arc-loop`.
// Second argument is the immutable git archive 70da6c3 fixture.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createInterface } from "node:readline";
import { createHash } from "node:crypto";
import {
  readFileSync as read,
  writeFileSync as write,
  mkdirSync,
  mkdtempSync,
  cpSync,
  readdirSync,
  statSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
const tgz = resolve(process.argv[2]),
  archive = resolve(process.argv[3]);
const hash = (b) => createHash("sha256").update(b).digest("hex"),
  json = (p) => JSON.parse(read(p));
const root = mkdtempSync(join(tmpdir(), "installed37-")),
  cwd = join(root, "consumer"),
  home = join(root, "home");
for (const p of [
  cwd,
  home,
  join(home, ".codex"),
  join(home, ".claude"),
  join(root, "tmp"),
])
  mkdirSync(p);
const env = {
  PATH: process.env.PATH,
  HOME: home,
  USERPROFILE: home,
  CODEX_HOME: join(home, ".codex"),
  CLAUDE_CONFIG_DIR: join(home, ".claude"),
  TMPDIR: join(root, "tmp"),
  XDG_CONFIG_HOME: join(home, ".config"),
  XDG_CACHE_HOME: join(home, ".cache"),
  XDG_DATA_HOME: join(home, ".local/share"),
  NO_COLOR: "1",
};
const opts = {
  cwd,
  env,
  encoding: "utf8",
  timeout: 30000,
  maxBuffer: 32 * 1024 * 1024,
};
const state = join(cwd, ".arc-loop"),
  exe = join(cwd, "node_modules/.bin/arc-loop");
console.log({ root, node: process.version, tgz, sha256: hash(read(tgz)) });
write(
  join(cwd, "package.json"),
  JSON.stringify({ name: "accept-37", private: true }),
);
const install = spawnSync(
  "npm",
  [
    "install",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    "--prefer-offline",
    tgz,
  ],
  {
    ...opts,
    timeout: 120000,
    env: {
      ...env,
      npm_config_cache:
        process.env.npm_config_cache ?? join(process.env.HOME, ".npm"),
    },
  },
);
assert.equal(install.status, 0, install.stderr);
console.log(
  "installed",
  json(join(cwd, "node_modules/arc-loop/package.json")).version,
);
cpSync(archive, state, { recursive: true });
const snapshot = (path = state) =>
  Object.fromEntries(
    readdirSync(path, { recursive: true })
      .sort()
      .map((k) => [
        k,
        statSync(join(path, k)).isDirectory() ? "/" : hash(read(join(path, k))),
      ]),
  );
const original = snapshot(archive);
assert.deepEqual(snapshot(), original);
const changes = (a, b = snapshot()) =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(
    (k) => a[k] !== b[k],
  );
const log = join(root, "events.jsonl");
const note = (x) => write(log, JSON.stringify(x) + "\n", { flag: "a" });
// Monitor external analyzer launches without editing or replacing any installed handler.
const preload = join(root, "audit.mjs"),
  audit = join(root, "children.log");
write(
  preload,
  `import {subscribe} from 'node:diagnostics_channel';import {appendFileSync} from 'node:fs';subscribe('child_process.spawn',({child})=>appendFileSync(${JSON.stringify(audit)},JSON.stringify(child.spawnargs)+'\\n'));`,
);
env.NODE_OPTIONS = `--import=${JSON.stringify(preload)}`;
function cli(args, refuse = false, text = false) {
  const r = spawnSync(exe, text ? args : [...args, "--json"], opts);
  const out = (r.stdout || r.stderr || "").trim();
  note({ cli: args, status: r.status, head: out.slice(0, 320) });
  assert.equal(
    r.status,
    refuse ? 2 : 0,
    `${args.slice(0, 3)} status=${r.status}: ${out.slice(0, 400)} ${r.error ?? ""}`,
  );
  return text ? out : JSON.parse(out);
}
const server = spawn(exe, ["--mcp"], {
  cwd,
  env,
  stdio: ["pipe", "pipe", "pipe"],
});
server.stderr.on("data", (d) => write(join(root, "stderr"), d, { flag: "a" }));
const lines = createInterface({ input: server.stdout })[Symbol.asyncIterator]();
let seq = 0;
function send(x) {
  server.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...x }) + "\n");
}
async function rpc(method, params) {
  const id = ++seq;
  send({ id, method, params });
  const timer = setTimeout(() => server.kill(), 30000);
  try {
    for (;;) {
      const row = await lines.next();
      assert.ok(!row.done, "MCP closed/timed out");
      const reply = JSON.parse(row.value);
      if (reply.id === id) {
        note({ method, params, head: row.value.slice(0, 320) });
        return reply;
      }
    }
  } finally {
    clearTimeout(timer);
  }
}
async function mcp(name, args = {}, refuse = false) {
  const r = await rpc("tools/call", { name, arguments: args });
  const error = r.error || r.result?.isError;
  assert.equal(!!error, refuse, `${name} ${JSON.stringify(r).slice(0, 450)}`);
  if (refuse) return JSON.stringify(r);
  const data = r.result.structuredContent ?? JSON.parse(r.result.content[0].text);
  return name !== "arc_assess" && r.result._meta?.cta ? {...data,cta:r.result._meta.cta} : data;
}
const arc = (op, id, options = {}, refuse = false) =>
  cli(
    [
      "arc",
      op,
      ...(id ? [id] : []),
      ...Object.entries(options).flatMap(([k, v]) => [
        "--" + k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()),
        typeof v === "string" ? v : JSON.stringify(v),
      ]),
    ],
    refuse,
  );
async function unchanged(fn) {
  const start = snapshot();
  try {
    return await fn();
  } finally {
    assert.deepEqual(changes(start), [], "unexpected record mutation");
  }
}
async function deny(op, id, options, code) {
  await unchanged(async () => {
    const c = arc(op, id, options, true);
    const m = await mcp(
      "arc_" + op,
      { ...(id ? { arc: id } : {}), ...options },
      true,
    );
    if (code) {
      assert.equal(c.code, code);
      assert.ok(m.includes(code), m.slice(0, 500));
    }
    note({ refused: op, code: c.code });
  });
}
const results = [];
async function run(n, fn) {
  try {
    const evidence = await fn();
    console.log(n, "OK", evidence ?? "");
    results.push({ n, ok: true, evidence });
  } catch (e) {
    const detail = e.stack.slice(0, 1200);
    console.log(n, "FAIL", detail);
    results.push({ n, ok: false, detail });
    process.exitCode = 1;
  }
}
const verbs =
    "assess assign check create decide list observe plan show verify".split(
      " ",
    ),
  legacy = [
    "open",
    "overview",
    "ledger",
    "loop",
    "turn",
    "run_start",
    "run_capture",
    "run_observe",
    "run_verify",
    "decide",
    "assess",
  ];
const old = "arc-000024",
  oldPath = join(archive, "arcs", old),
  prior = json(join(oldPath, "arc.json")),
  turnPath = join(oldPath, "loops/loop-000001/turns/turn-000001");
const oldPlan = json(join(turnPath, "plan.json")),
  oldDecision = json(
    join(oldPath, "assessments/decision-000001/arcAssessment.json"),
  ),
  oldFacts = json(join(turnPath, "runs/run-000002/observations.json"));
let tools, manifest;
try {
  const init = await rpc("initialize", {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "independent37", version: "1" },
  });
  assert.equal(init.result.serverInfo.name, "arc-loop");
  send({ method: "notifications/initialized" });
  tools = (await rpc("tools/list", {})).result.tools;
  write(join(root, "tools.json"), JSON.stringify(tools, null, 2));
  manifest = cli(["--llms"], false, true);
  await run(1, () =>
    unchanged(() => {
      for (const v of verbs) {
        assert.ok(
          manifest.includes("`arc-loop arc " + v + "`") ||
            manifest.includes("`arc-loop arc " + v + " "),
          v,
        );
        const s = cli(["arc", v, "--schema"]);
        assert.ok(s.options || s.args);
      }
      return verbs;
    }),
  );
  await run(2, () =>
    unchanged(async () => {
      assert.deepEqual(
        tools
          .map((t) => t.name)
          .filter((n) => n.startsWith("arc_"))
          .sort(),
        verbs.map((v) => "arc_" + v),
      );
      for (const v of verbs) {
        const schema = cli(["arc", v, "--schema"]);
        const props = tools.find((t) => t.name === "arc_" + v).inputSchema
          .properties;
        assert.deepEqual(
          Object.keys(props).sort(),
          [
            ...Object.keys(schema.args?.properties ?? {}),
            ...Object.keys(schema.options?.properties ?? {}),
          ].sort(),
          v,
        );
      }
      assert.deepEqual(await mcp("arc_show", { arc: old }), arc("show", old));
      await mcp("arc_create", { ideal: "Missing required criteria" }, true);
      await mcp("arc_check", { arc: old }, true);
      arc("check", old, {}, true);
      return "tools/list + schemas, history and refusals; mutations cross-checked below";
    }),
  );
  await run(3, () =>
    unchanged(() => {
      cli(["skills", "add", "--no-global"]);
      const p = join(cwd, ".agents/skills/arc-loop/SKILL.md"),
        skill = read(p, "utf8");
      assert.equal(
        skill,
        read(
          join(cwd, "node_modules/arc-loop/src/skills/arc-loop/SKILL.md"),
          "utf8",
        ),
      );
      const missing = verbs.filter(
        (v) => !skill.includes("arc " + v) && !skill.includes("arc_" + v),
      );
      console.log("skill manual review:", p, hash(skill));
      assert.deepEqual(
        missing,
        [],
        "missing actions in installed guide (lexical smoke only)",
      );
      return "manual review of instructions required";
    }),
  );
  await run(4, () =>
    unchanged(async () => {
      for (const name of legacy) {
        const cmd = name.split("_");
        assert.ok(
          !manifest.includes("`arc-loop " + cmd.join(" ") + " ") &&
            !manifest.includes("`arc-loop " + cmd.join(" ") + "`"),
        );
        assert.ok(!tools.some((t) => t.name === name));
        await mcp(name, { arc: old }, true);
        cli([...cmd, old], true);
      }
      return "old CLI/MCP calls refused";
    }),
  );
  await run(5, () =>
    unchanged(async () => {
      assert.deepEqual(cli([]), arc("list"));
      assert.deepEqual(await mcp("arc_list"), cli([]));
      for (const op of ["vision show", "memory list"])
        assert.deepEqual(await mcp(op.replace(" ", "_")), cli(op.split(" ")));
      assert.equal(cli(["prepare"]).mode, "orientation");
      assert.equal((await mcp("prepare")).mode, "orientation");
      const actions = cli(["tools", "list"]).filter(
        (t) => t.state === "active" && !t.issue,
      );
      assert.ok(actions.length);
      assert.deepEqual(
        tools
          .map((t) => t.name)
          .filter((n) => n.startsWith("tools_"))
          .sort(),
        actions.map((t) => "tools_call_" + t.id).sort(),
      );
      for (const v of ["add", "enable", "disable", "remove"]) {
        assert.ok(!manifest.includes("`arc-loop tools " + v));
        await mcp("tools_" + v, {}, true);
      }
      return actions.map((t) => t.id);
    }),
  );
  await run(24, () =>
    unchanged(async () => {
      const h = arc("show", old);
      assert.equal(h.idealState, prior.idealState);
      assert.deepEqual(h.criteria, prior.criteria);
      assert.equal(h.loops[0].turns[0].hypothesis, oldPlan.hypothesis);
      assert.deepEqual(h.position.evidence, oldDecision.evidence);
      assert.equal(h.position.summary, oldDecision.summary);
      assert.equal(h.assessmentBasis.length, 3);
      for (const b of h.assessmentBasis) {
        assert.equal(b.state, "HISTORICAL");
        assert.deepEqual(
          b.observation,
          oldFacts.checks.find((c) => c.id === b.reference.checkId),
        );
      }
      assert.deepEqual(await mcp("arc_show", { arc: old }), h);
      assert.deepEqual(changes(original), []);
      return h.position.verdict;
    }),
  );
  const criteria = [
      { id: "ISC-1", criterion: "A passenger sees the destination." },
      { id: "ISC-2", criterion: "The passenger arrives." },
    ],
    ideal = "Route north by the blue line";
  const vision = {
      version: "vision-000009",
      contributions: [{ arcCriterionId: "ISC-1", visionCriterionId: "ISC-28" }],
    },
    create = { ideal, criteria, vision };
  let id;
  const question = "Can a passenger read this sign?",
    prediction = {
      goal: "Readable destination",
      hypothesis: "Large type works",
      alternative: "Contrast is decisive",
      observation: "Two sizes are available",
      intervention: "Show the larger sign",
      falsifier: "Destination is read incorrectly",
      checks: ["Read destination"],
      lessonRefs: ["lesson-000016"],
    },
    plan = { question, prediction };
  const show = () => arc("show", id);
  let first, base, firstPlan;
  await run(7, async () => {
    await deny(
      "create",
      null,
      { ...create, vision: { ...vision, version: "vision-000008" } },
      "STALE_VISION",
    );
    const opened = arc("create", null, create);
    id = opened.arcId;
    assert.ok(id);
    assert.deepEqual(opened.vision, {
      ...vision,
      sha256: cli(["vision", "show"]).sha256,
    });
    assert.deepEqual(opened.criteria, criteria);
    await unchanged(async () =>
      assert.deepEqual(await mcp("arc_create", create), opened),
    );
    base = join(state, "arcs", id);
    return id;
  });
  await run(8, async () => {
    first = await mcp("arc_plan", { arc: id, ...plan });
    assert.deepEqual(first.lessonRefs, prediction.lessonRefs);
    const t = show().loops[0].turns[0];
    assert.equal(t.hypothesis, prediction.hypothesis);
    assert.equal(t.falsifier, prediction.falsifier);
    assert.deepEqual(t.lessonRefs, prediction.lessonRefs);
    assert.deepEqual(t.runs, []);
    assert.ok(first.loopId && first.turnId && first.checks[0].id);
    firstPlan = snapshot(base);
    await unchanged(() => assert.deepEqual(arc("plan", id, plan), first));
    return [first.loopId, first.turnId];
  });
  await run(9, async () => {
    const next = arc("plan", id, {
      question,
      prediction: { ...prediction, hypothesis: "High contrast works" },
    });
    assert.equal(next.loopId, first.loopId);
    assert.notEqual(first.turnId, next.turnId);
    const h = show();
    assert.equal(h.loops.length, 1);
    assert.equal(h.loops[0].turns.length, 2);
    const now = snapshot(base);
    assert.ok(Object.keys(firstPlan).every((k) => firstPlan[k] === now[k]));
    return next.turnId;
  });
  await run(10, async () => {
    const next = await mcp("arc_plan", {
      arc: id,
      question: "Can the passenger board?",
      prediction: {
        ...prediction,
        hypothesis: "Boarding is accessible",
        checks: ["Board unassisted"],
      },
    });
    assert.notEqual(next.loopId, first.loopId);
    assert.deepEqual(
      show().loops.map((l) => l.turns.length),
      [2, 1],
    );
    await deny("plan", id, {
      question,
      prediction: { ...prediction, ideal: "Different promise" },
    });
    const other = arc("create", null, { ideal: "Return by boat", criteria });
    assert.notEqual(other.arcId, id);
    assert.equal(show().idealState, ideal);
    assert.deepEqual(show().criteria, criteria);
    return other.arcId;
  });
  const focus = { question, hypothesis: prediction.hypothesis },
    target = "north sign",
    A = { target, revision: "red" },
    B = { target, revision: "blue" },
    facts = [
      {
        observed: "Passenger read North on red",
        outcome: "PASS",
        evidence: "fixture:red/1",
      },
    ];
  let a, b;
  await run(15, async () => {
    await deny("assign", id, A, "AMBIGUOUS_PLAN");
    a = arc("assign", id, { ...focus, ...A });
    b = await mcp("arc_assign", { arc: id, ...focus, ...B });
    assert.ok(a.address && b.address && a.address !== b.address);
    assert.deepEqual(a.assignment.checks, b.assignment.checks);
    await deny("observe", id, { facts }, "AMBIGUOUS_ASSIGNMENT");
    await deny(
      "observe",
      id,
      { address: a.address, revision: B.revision, facts },
      "NO_MATCHING_ASSIGNMENT",
    );
    assert.deepEqual(
      show().loops[0].turns[0].runs.map((r) => r.state),
      ["AWAITING_RETURN", "AWAITING_RETURN"],
    );
    return [a.address, b.address];
  });
  await run(14, async () => {
    const input = { address: a.address, revision: A.revision, facts };
    const receipt = await mcp("arc_observe", { arc: id, ...input });
    assert.equal(receipt.assignment.revision, A.revision);
    assert.equal(receipt.state, "VERIFIED");
    assert.deepEqual(receipt.observations.checks, [
      { id: a.assignment.checks[0].id, ...facts[0] },
    ]);
    await unchanged(() => assert.deepEqual(arc("observe", id, input), receipt));
    return receipt.observations.checks;
  });
  const judge = (evidence, verdict = "reached") => ({
      judgement: {
        summary: "The passenger read North; arrival still lacks support.",
        verdict,
        evidence,
      },
    }),
    link = (revision, criterionId = "ISC-1") => ({ revision, criterionId });
  await run(26, async () => {
    const h = show().loops[0].turns[0];
    assert.deepEqual(
      h.runs.map((r) => r.state),
      ["VERIFIED", "AWAITING_RETURN"],
    );
    await deny(
      "assess",
      id,
      judge([link("red"), link("blue", "ISC-2")]),
      "NO_MATCHING_ASSIGNMENT",
    );
    const applied = arc("assess", id, judge([link("red")], "open"));
    assert.equal(applied.verdict, "open");
    assert.equal(
      show().assessmentBasis[0].observation.observed,
      facts[0].observed,
    );
    assert.equal(show().loops[0].turns[0].runs[1].state, "AWAITING_RETURN");
    return "A applied; B pending";
  });
  await run(20, async () => {
    const choice = {
      revision: "red",
      decision: "Use the large sign",
      reason: "The passenger read North",
    };
    const before = snapshot(),
      prior = show().position;
    const d = await mcp("arc_decide", { arc: id, ...choice });
    assert.equal(d.reason, choice.reason);
    assert.equal(d.decision, choice.decision);
    assert.deepEqual(show().position, prior);
    const added = changes(before).filter((k) => snapshot()[k] !== "/");
    assert.equal(added.length, 1);
    assert.ok(added[0].endsWith("/decision.json"));
    await unchanged(() => assert.deepEqual(arc("decide", id, choice), d));
    return added;
  });
  await run("22a", async () => {
    await deny(
      "assess",
      id,
      judge([link("red")]),
      "ARC_CRITERIA_NOT_EVIDENCED",
    );
    return "missing criterion refused";
  });
  let simple, red, blue, selected;
  const only = { id: "ISC-1", criterion: "A passenger sees the destination." };
  await run(21, async () => {
    simple = (
      await mcp("arc_create", {
        ideal: "One leg via the station",
        criteria: [only],
      })
    ).arcId;
    arc("plan", simple, plan);
    red = arc("assign", simple, A);
    arc("observe", simple, { address: red.address, facts });
    const noVerdict = {
      judgement: { summary: "Saw North", evidence: [link("red")] },
    };
    await deny("assess", simple, noVerdict);
    const explicit = {
      judgement: { ...noVerdict.judgement, verdict: "reached" },
    };
    selected = await mcp("arc_assess", { arc: simple, ...explicit });
    const h = arc("show", simple);
    assert.equal(h.position.verdict, "reached");
    assert.deepEqual(h.loops[0].turns[0].runs[0].decisions, []);
    assert.equal(
      selected.evidence[0].resultSha256,
      h.loops[0].turns[0].runs[0].resultSha256,
    );
    return selected.evidence;
  });
  await run(23, async () => {
    blue = arc("assign", simple, B);
    const latest = [
      {
        observed: "Could not read the blue sign",
        evidence: "fixture:blue/1",
        outcome: "FAIL",
      },
    ];
    arc("observe", simple, { address: blue.address, facts: latest });
    await deny("verify", simple, {}, "AMBIGUOUS_ASSIGNMENT");
    await deny(
      "decide",
      simple,
      { decision: "Choose a sign", reason: "Underspecified" },
      "AMBIGUOUS_ASSIGNMENT",
    );
    await deny(
      "assess",
      simple,
      judge([{ criterionId: "ISC-1" }]),
      "AMBIGUOUS_ASSIGNMENT",
    );
    return unchanged(async () => {
      const h = arc("show", simple);
      assert.deepEqual(await mcp("arc_show", { arc: simple }), h);
      assert.deepEqual(h.position.evidence, selected.evidence);
      assert.equal(
        h.assessmentBasis[0].observation.observed,
        facts[0].observed,
      );
      const runs = h.loops[0].turns[0].runs;
      assert.equal(runs.at(-1).observations[0].observed, latest[0].observed);
      assert.equal(
        h.assessmentBasis[0].reference.resultSha256,
        runs[0].resultSha256,
      );
      assert.notEqual(runs[0].resultSha256, runs[1].resultSha256);
      return runs.map((r) => r.status);
    });
  });
  await run(25, async () => {
    const h = arc("show", old),
      prior = h.loops[0].turns[0].runs[1];
    await unchanged(async () => {
      const before = arc("verify", old, { address: prior.address });
      assert.equal(before.state, "HISTORICAL");
      assert.deepEqual(before.observations, oldFacts);
      assert.deepEqual(
        await mcp("arc_verify", { arc: old, address: prior.address }),
        before,
      );
      const now = arc("verify", simple, { address: red.address });
      assert.equal(now.state, "VERIFIED");
      assert.notDeepEqual(
        before.assignment.instrument,
        now.assignment.instrument,
      );
      await deny(
        "verify",
        simple,
        { address: red.address, revision: B.revision },
        "NO_MATCHING_ASSIGNMENT",
      );
    });
    // Build an independent corruption fixture; skip the red assignment when copying.
    const broken = join(root, "damaged"),
      tree = join(broken, ".arc-loop");
    mkdirSync(broken);
    const rel = (r) =>
      join(
        "arcs",
        simple,
        "loops",
        r.assignment.loopId,
        "turns",
        r.assignment.turnId,
        "runs",
        r.assignment.runId,
        "assignment.json",
      );
    cpSync(state, tree, {
      recursive: true,
      filter: (p) => p !== join(state, rel(red)),
    });
    cpSync(join(state, rel(blue)), join(tree, rel(red)));
    const before = snapshot(tree);
    const mismatch = spawnSync(
      exe,
      ["arc", "verify", simple, "--address", red.address, "--json"],
      { ...opts, cwd: broken },
    );
    const error = JSON.parse(mismatch.stdout || mismatch.stderr);
    note({ damaged: true, status: mismatch.status, error });
    assert.equal(mismatch.status, 2);
    assert.equal(error.code, "ASSIGNMENT_MISMATCH");
    assert.deepEqual(changes(before, snapshot(tree)), []);
    return "VERIFIED / HISTORICAL / ASSIGNMENT_MISMATCH";
  });
  await run("22b", async () => {
    const compound = arc("create", null, {
      ideal: "Read and reach the platform",
      criteria: [
        {
          id: "ISC-1",
          criterion: "Passenger reads North AND arrives at the platform.",
        },
      ],
    }).arcId;
    const p = arc("plan", compound, {
      question,
      prediction: {
        ...prediction,
        checks: ["Reads North", "Arrives at platform"],
      },
    });
    const assigned = arc("assign", compound, A);
    const parts = [
      { id: p.checks[0].id, ...facts[0] },
      {
        id: p.checks[1].id,
        outcome: "NOT_RUN",
        reason: "No arrival observation",
      },
    ];
    const receipt = arc("observe", compound, {
      address: assigned.address,
      facts: parts,
    });
    assert.equal(receipt.result.status, "INCOMPLETE");
    const one = { criterionId: "ISC-1", checkId: p.checks[0].id };
    await deny(
      "assess",
      compound,
      judge([{ criterionId: "ISC-1" }]),
      "AMBIGUOUS_CHECK",
    );
    const incomplete = judge([one]);
    const before = snapshot();
    const proc = spawnSync(
      exe,
      [
        "arc",
        "assess",
        compound,
        "--judgement",
        JSON.stringify(incomplete.judgement),
        "--json",
      ],
      opts,
    );
    const answer = JSON.parse(proc.stdout || proc.stderr);
    const after = arc("show", compound);
    const parallel = await rpc("tools/call", {
      name: "arc_assess",
      arguments: { arc: compound, ...incomplete },
    });
    note({ mcpPartial: parallel });
    note({
      compound,
      parts,
      status: proc.status,
      answer,
      changes: changes(before),
    });
    assert.ok(
      proc.status === 2 &&
        (parallel.error || parallel.result?.isError) &&
        after.position.verdict === "unknown" &&
        changes(before).length === 0,
      `R-05 explicit partial citation: ${compound} exit=${proc.status} verdict=${after.position.verdict} ${changes(before).join(",")}`,
    );
    return answer.code;
  });
  await run("audit", () => {
    const final = snapshot();
    const historicalChanges = Object.keys(original).filter(
      (k) => original[k] !== final[k],
    );
    assert.deepEqual(historicalChanges, []);
    const children = existsSync(audit)
      ? read(audit, "utf8").trim().split("\n")
      : [];
    assert.deepEqual(
      children.filter((x) => x.includes("diagnostics")),
      [],
    );
    return {
      preserved: Object.keys(original).length,
      childProcesses: children.length,
    };
  });
} finally {
  server.stdin.end();
  server.kill();
  write(join(root, "summary.json"), JSON.stringify(results, null, 2));
  console.log(
    "report",
    root,
    "failed",
    results.filter((x) => !x.ok).map((x) => x.n),
  );
}
