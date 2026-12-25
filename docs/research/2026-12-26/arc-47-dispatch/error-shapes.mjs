import { Schema as S, Data } from "effect";
const root = new Error("root");
class E1 extends S.TaggedError()("E1", { code: S.String, message: S.String, detail: S.String }) {}
class E2 extends Data.TaggedError("E2") {}
const a = new E1({ code: "CODE", message: "human words", detail: "d" });
console.log("S fields", { message: a.message, code: a.code, detail: a.detail, cause: a.cause, ownCause: Object.hasOwn(a, "cause"), json: JSON.stringify(a) });
const b = new E2({ code: "CODE", message: "human words", detail: "d" });
console.log("D fields", { message: b.message, code: b.code, detail: b.detail, cause: b.cause, ownCause: Object.hasOwn(b, "cause"), json: JSON.stringify(b) });
try { console.log("S with cause arg", new E1({ code: "CODE", message: "m", detail: "d", cause: root }).cause === root); } catch (e) { console.log("S cause arg err", e.message); }
try { console.log("D with cause arg", new E2({ code: "CODE", message: "m", detail: "d", cause: root }).cause === root); } catch (e) { console.log("D cause arg err", e.message); }
const c = new E1({ code: "CODE", message: "m", detail: "d" }); c.cause = root; console.log("S assigned cause", c.cause === root);
const d = new E2({ code: "CODE", message: "m", detail: "d" }); d.cause = root; console.log("D assigned cause", d.cause === root);
console.log("S encode", S.encodeUnknownSync(E1)(new E1({code:"C",message:"m",detail:"d"})) );
