import { execFile } from "node:child_process";
import { readFile, realpath, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { promisify } from "node:util";

const child = promisify(execFile);
const languageService = "@effect/language-service";
const scope = "configured-effect-diagnostics-for-one-file";
const inside = (root, path) => {
  const part = relative(root, path);
  return part !== "" && part !== ".." && !part.startsWith(".." + sep) && !isAbsolute(part);
};
const integer = n => Number.isSafeInteger(n) && n >= 0;
const unavailable = (reason, fact = {}) => ({ status: "unavailable", scope, reason, ...fact });

/** The project owns its compiler, plugin version and configuration. No npx, shell,
 * auto-install, patch/fix command, or import of the program being analysed. */
export async function observe(input, context) {
  const file = input?.file;
  if (typeof file !== "string" || !file || file.length > 2048 || file.includes("\0") ||
      isAbsolute(file) || !/\.(?:[cm]?ts|tsx)$/i.test(file)) throw new TypeError("Expected a project-relative TypeScript source file");
  const root = await realpath(context.projectDir);
  const target = resolve(root, file);
  if (!inside(root, target)) throw new TypeError("File outside project");
  let sourceFile;
  try { sourceFile = await realpath(target); if (!(await stat(sourceFile)).isFile()) return unavailable("file-not-found", { file }); }
  catch { return unavailable("file-not-found", { file }); }
  if (!inside(root, sourceFile)) throw new TypeError("File outside project");
  const localFile = relative(root, sourceFile).split(sep).join("/");
  const require = createRequire(join(root, "package.json"));
  const versions = {};
  let bin;
  for (const name of ["effect", "typescript", languageService]) {
    let descriptor;
    try { descriptor = require.resolve(name + "/package.json"); }
    catch { return unavailable("project-package-unavailable", { file: localFile, package: name, versions }); }
    try {
      const pkg = JSON.parse(await readFile(descriptor, "utf8"));
      if (pkg.name !== name || typeof pkg.version !== "string") throw new Error();
      versions[name] = pkg.version;
      if (name === languageService) {
        const name = pkg.bin?.["effect-language-service"];
        if (typeof name !== "string" || isAbsolute(name)) throw new Error();
        const packageRoot = await realpath(dirname(descriptor));
        bin = await realpath(resolve(packageRoot, name));
        if (!inside(packageRoot, bin) || !(await stat(bin)).isFile()) throw new Error();
      }
    } catch { return unavailable("invalid-project-package", { file: localFile, package: name, versions }); }
  }
  const fact = { file: localFile, versions };
  if (!/^4\./.test(versions.effect) || !/^[56]\./.test(versions.typescript))
    return unavailable("unsupported-project-toolchain", fact);
  let stdout, exitCode = 0;
  try {
    ({ stdout } = await child(process.execPath, [bin, "diagnostics", "--file", sourceFile, "--format", "json"],
      { cwd: root, encoding: "utf8", windowsHide: true, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 }));
  } catch (e) {
    // Official CLI returns 1 for diagnostic errors. Discard incomplete output from transport failures.
    if (e.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") return unavailable("official-output-limit", fact);
    if (e.killed || e.signal) return unavailable("official-command-interrupted", fact);
    if (e.code !== 1) return unavailable("official-command-failed", { ...fact, ...(integer(e.code) ? { exitCode: e.code } : {}) });
    stdout = e.stdout; exitCode = 1;
  }
  let report;
  try { report = JSON.parse(stdout); } catch { return unavailable("invalid-official-report", { ...fact, exitCode }); }
  const s = report?.summary;
  if (!s || !["filesChecked","totalFiles","errors","warnings","messages"].every(k => integer(s[k])) ||
      !Array.isArray(report.diagnostics)) return unavailable("invalid-official-report", { ...fact, exitCode });
  const measured = { ...fact, exitCode, summary: { filesChecked: s.filesChecked, totalFiles: s.totalFiles, errors:s.errors, warnings:s.warnings, messages:s.messages } };
  if (s.filesChecked === 0) return unavailable("file-not-checked", measured);
  if (s.filesChecked !== 1 || s.totalFiles !== 1 || (exitCode === 1) !== (s.errors > 0) ||
      [["error",s.errors],["warning",s.warnings],["message",s.messages]].some(
        ([level, n]) => report.diagnostics.filter(d => d?.severity === level).length !== n) ||
      s.errors + s.warnings + s.messages !== report.diagnostics.length)
    return unavailable("inconsistent-official-report", measured);
  const diagnostics = [];
  for (const d of report.diagnostics) {
    if (!d || typeof d.file !== "string" || resolve(root, d.file) !== sourceFile ||
        typeof d.name !== "string" || !integer(d.code) || !Number.isSafeInteger(d.line) || d.line < 1 ||
        !Number.isSafeInteger(d.column) || d.column < 1 || typeof d.message !== "string" || typeof d.severity !== "string")
      return unavailable("inconsistent-official-report", measured);
    diagnostics.push({ ...d, file: localFile });
  }
  return { status:"observed", scope, ...measured, diagnostics };
}
