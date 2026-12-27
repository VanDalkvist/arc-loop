import { execFileSync } from "node:child_process";
import ts from "typescript";

// Run from the repository root with its locked TypeScript installed.
// Use immutable commit hashes, not the current contents of src/.
const refs = [
  "94febe465ac8704b383ae089207932fccfa10e7b",
  "f51ae033416ff75285833f6dffddac3e80224089",
  "ee403fde43ad060a317a3e1245674675fbd6df36",
];
const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 20e6 });
const production = p => /^src\/.+\.(ts|mjs|cjs)$/.test(p)
  && !p.includes("/fixtures/") && !/\.(test|spec)\./.test(p);
const test = p => /^src\/.+\.(test|spec)\.(ts|mjs|cjs)$/.test(p);
const core = p => /^src\/(modules|composition)\//.test(p);
const counts = s => s.split("\n").length - Number(s.endsWith("\n"));
function measure(ref) {
  const paths = git("ls-tree", "-r", "--name-only", ref, "src").trim().split("\n").filter(production);
  const m = {ref, productionFiles: paths.length, productionLOC: 0, coreFiles: 0, coreLOC: 0,
    importsEffect: [], localFailDefinitions: [], sharedFailureImports: [], messageParserFiles: [],
    coreFailRefusalCallSites: 0, providerFailRefusalCallSites: 0, coreFailureCodeSites: 0,
    directCoreThrowErrorSites: []};
  for (const p of paths) {
    const s = git("show", ref + ":" + p);
    m.productionLOC += counts(s);
    if (core(p)) { m.coreFiles++; m.coreLOC += counts(s); }
    if (/import .*from ["']effect["']/.test(s)) m.importsEffect.push(p);
    if (core(p)) {
      if (/(?:const|function) fail\s*(?:=|\()/.test(s)) m.localFailDefinitions.push(p);
      if (/from ["'](?:\.\.\/)+(?:modules\/)?failure\/index\.ts["']/.test(s)) m.sharedFailureImports.push(p);
      if (/\^\[A-Z_\]\+\(\?=:\|\$\)/.test(s)) m.messageParserFiles.push(p);
    }
    const tree = ts.createSourceFile(p, s, ts.ScriptTarget.Latest, true);
    function walk(n) {
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression)) {
        const name = n.expression.text;
        if (name === "fail" || name === "refusal") {
          if (core(p)) m.coreFailRefusalCallSites++; else m.providerFailRefusalCallSites++;
        }
        if (core(p) && name === "failureCode") m.coreFailureCodeSites++;
      }
      if (core(p) && ts.isThrowStatement(n) && n.expression &&
          (ts.isCallExpression(n.expression) || ts.isNewExpression(n.expression)) &&
          n.expression.expression.getText(tree) === "Error") {
        m.directCoreThrowErrorSites.push(p + ":" + (tree.getLineAndCharacterOfPosition(n.getStart(tree)).line + 1));
      }
      ts.forEachChild(n, walk);
    }
    walk(tree);
  }
  return m;
}
function diff(from, to) {
  const entries = git("diff", "--numstat", from, to, "--", "src").trim().split("\n").filter(Boolean).map(line => {
    const [add, del, path] = line.split("\t"); return {path, add: Number(add), del: Number(del)};
  });
  const stat = pred => entries.filter(x => pred(x.path)).reduce((a, x) => ({
    files: a.files + 1, added: a.added + x.add, removed: a.removed + x.del
  }), { files: 0, added: 0, removed: 0 });
  return {from, to, production: stat(production), tests: stat(test)};
}
console.log(JSON.stringify({ snapshots: refs.map(measure), diffs: [diff(refs[0], refs[1]), diff(refs[0], refs[2])] }, null, 2));
