import { spawn } from "node:child_process";

const child = spawn(process.execPath, ["incur-app-main.mjs", "--mcp"], { cwd: process.cwd(), env: { ...process.env, PROBE_LOG: process.env.PROBE_LOG ?? "" }, stdio: ["pipe", "pipe", "pipe"] });
let buf = "";
const messages = [];
let waiters = [];
child.stdout.on("data", d => {
  buf += d.toString();
  let idx;
  while ((idx = buf.indexOf("\n")) !== -1) {
    const line = buf.slice(0, idx).trim();
    buf = buf.slice(idx + 1);
    if (!line) continue;
    try { const m = JSON.parse(line); messages.push(m); waiters = waiters.filter(w => { if (w.pred(m)) { w.resolve(m); return false; } return true; }); } catch (e) { messages.push({ parseError: String(e), line }); }
  }
});
child.stderr.on("data", d => process.stderr.write("STDERR: " + d));
let nextId = 1;
function send(method, params, notify = false) {
  const msg = notify ? { jsonrpc: "2.0", method, params } : { jsonrpc: "2.0", id: nextId++, method, params };
  child.stdin.write(JSON.stringify(msg) + "\n");
  return msg.id;
}
function waitFor(id) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout waiting " + id)), 4000);
    const found = messages.find(m => m.id === id);
    if (found) { clearTimeout(t); resolve(found); return; }
    waiters.push({ pred: m => m.id === id, resolve: m => { clearTimeout(t); resolve(m); } });
  });
}
const initId = send("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "probe", version: "1" } });
const init = await waitFor(initId);
console.log("INIT", JSON.stringify(init.result ?? init.error));
send("notifications/initialized", {}, true);
const listId = send("tools/list", {});
const list = await waitFor(listId);
console.log("TOOLS", JSON.stringify(list.result?.tools?.map(t => ({ name: t.name, description: t.description?.slice(0, 70), input: t.inputSchema, output: t.outputSchema ? Object.keys(t.outputSchema.properties ?? {}) : null, annotations: t.annotations }))));
const call = async (name, args) => {
  const id = send("tools/call", { name, arguments: args });
  return waitFor(id);
};
for (const [name, args] of [
  ["arc_check", { arc: "arc-000001", plan: "arc-000001/loop-000001/turn-000001", target: "src/bad.ts", sample: "s1" }],
  ["arc_check", { arc: "arc-000001", plan: "arc-000001/loop-000001/turn-000001" }],
  ["arc_check", { arc: "arc-000001", target: "src/bad.ts", extra: 1 }],
  ["arc_show", { arc: "arc-000001" }],
  ["arc_check", {}],
]) {
  const r = await call(name, args);
  console.log("CALL", name, JSON.stringify(args));
  console.log(JSON.stringify(r.result ?? r.error).slice(0, 1600));
}
console.log("OWNER IN LIST", list.result?.tools?.some(t => t.name.includes("owner")));
child.kill();
