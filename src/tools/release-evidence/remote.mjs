import { spawn } from 'node:child_process';
import { devNull, tmpdir } from 'node:os';
import { mkdtempSync, rmSync, readdirSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import semver from 'semver';

// A source release is a remote Git assertion, not an installed package or an arc assessment.
const scope = 'git-source-release';
const SHA = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const maxOutput = 1024 * 1024;
const maxStorage = 128 * 1024 * 1024;
const maxEntries = 100_000;
const gitFlags = ['-c', 'credential.helper=', '-c', 'http.extraHeader=', '-c', 'http.followRedirects=false',
  '-c', 'protocol.allow=never', '-c', 'protocol.https.allow=always', '-c', 'core.hooksPath=' + devNull,
  '-c', 'fetch.fsckObjects=true', '-c', 'transfer.fsckObjects=true'];

function exactVersion(value) {
  if (typeof value !== 'string' || value.length > 256) return false;
  const parsed = semver.parse(value);
  return parsed !== null && value === parsed.version + (parsed.build.length ? '+' + parsed.build.join('.') : '');
}
function inputs(input, settings) {
  if (!input || !exactVersion(input.version)) throw new TypeError('Expected exact canonical SemVer version');
  if (typeof input.expectedCommit !== 'string' || !SHA.test(input.expectedCommit)) throw new TypeError('Expected full lowercase Git commit SHA (40 or 64 hex)');
  const branch = settings.branch ?? 'main';
  if (typeof branch !== 'string' || branch.length > 240 || !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(branch)) throw new TypeError('Expected a Git branch name');
  const packageName = settings.packageName;
  if (packageName !== undefined && (typeof packageName !== 'string' || !packageName.length || packageName.length > 214 || /\s/.test(packageName))) throw new TypeError('Invalid expected package name');
  return { version: input.version, expectedCommit: input.expectedCommit, branch, packageName };
}
function publicRemote(value) {
  if (typeof value !== 'string' || value.length > 2048 || /[\s\\]/.test(value)) throw new TypeError('Expected public GitHub HTTPS remote');
  let url;
  try { url = new URL(value); } catch { throw new TypeError('Expected public GitHub HTTPS remote'); }
  if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.port || url.search || url.hash || /[?#]/.test(value)) throw new TypeError('Only public GitHub HTTPS owner/repo remotes are supported');
  const path = /^\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?)\/([A-Za-z0-9._-]{1,100})\/?$/.exec(url.pathname);
  if (!path) throw new TypeError('Expected GitHub owner/repo path');
  const repo = path[2].replace(/\.git$/i, '');
  if (!repo || repo === '.' || repo === '..') throw new TypeError('Invalid GitHub repository name');
  // Reconstruct from the validated slug. Embedded credentials never enter Git argv or receipts.
  return `https://github.com/${path[1]}/${repo}.git`;
}
// A local SSH-style origin is only a repository address. Never use SSH or its credentials.
function originAddress(value) {
  const match = /^(?:git@github\.com:|ssh:\/\/git@github\.com\/)([A-Za-z0-9._/-]+)$/.exec(value);
  return publicRemote(match ? 'https://github.com/' + match[1] : value);
}
function isolatedEnv(workspace) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
  return { ...env, HOME: workspace, USERPROFILE: workspace, XDG_CONFIG_HOME: workspace,
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_SYSTEM: devNull,
    GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', LC_ALL: 'C' };
}
function storageExceeded(root) {
  let bytes = 0, entries = 0; const pending = [root];
  while (pending.length) {
    const path = pending.pop();
    let stat;
    try { stat = lstatSync(path); } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    if (++entries > maxEntries || (bytes += stat.size) > maxStorage) return true;
    if (stat.isDirectory()) { try { for (const name of readdirSync(path)) pending.push(join(path, name)); }
      catch (error) { if (error.code !== 'ENOENT') throw error; } }
  }
  return false;
}
function nativeGit(args, { cwd, env, workspace, deadline }) {
  const remaining = Math.min(20_000, deadline - Date.now());
  if (remaining <= 0) return Promise.resolve({ code: null, stdout: '', failure: 'deadline' });
  return new Promise(resolve => {
    const child = spawn('git', args, { cwd, env, shell: false, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    let failure, length = 0; const output = [];
    const stop = reason => {
      if (failure) return;
      failure = reason;
      try { if (child.pid && process.platform !== 'win32') process.kill(-child.pid, 'SIGKILL'); else child.kill('SIGKILL'); }
      catch { /* process already ended */ }
    };
    const timer = setTimeout(() => stop('timeout'), remaining);
    const monitor = setInterval(() => { try { if (storageExceeded(workspace)) stop('storage-limit'); } catch { stop('storage-monitor-failed'); } }, 150);
    child.stdout.on('data', chunk => { length += chunk.length; if (length > maxOutput) stop('output-limit'); else output.push(chunk); });
    child.stderr.on('data', chunk => { length += chunk.length; if (length > maxOutput) stop('output-limit'); });
    child.on('error', () => stop('git-unavailable'));
    child.on('close', code => {
      clearTimeout(timer); clearInterval(monitor);
      try { if (storageExceeded(workspace)) failure ??= 'storage-limit'; } catch { failure ??= 'storage-monitor-failed'; }
      resolve({ code: failure ? null : code, stdout: Buffer.concat(output).toString('utf8'), ...(failure ? { failure } : {}) });
    });
  });
}
function parseAdvertisement(stdout, refs) {
  const result = {};
  for (const line of stdout.split(/\r?\n/).filter(Boolean)) {
    const [sha, ref, extra] = line.split('\t');
    if (extra !== undefined || !SHA.test(sha) || !refs.includes(ref) || Object.hasOwn(result, ref)) return null;
    result[ref] = sha;
  }
  return result;
}
function snapshotKey(ad, refs) { return JSON.stringify(refs.map(ref => ad[ref] ?? null)); }
function manifest(output) {
  if (output.code !== 0 || output.failure || Buffer.byteLength(output.stdout, 'utf8') > maxOutput) return null;
  try {
    const data = JSON.parse(output.stdout);
    return { version: typeof data.version === 'string' ? data.version : null, name: typeof data.name === 'string' ? data.name : null };
  } catch { return null; }
}

// Module-local provider factory. The production exports below bind nativeGit permanently.
// This seam only allows local test code to substitute its trusted runner, never input/context.
export function _withGit(run) {
  async function read(input, context) {
    const settings = context?.settings ?? {};
    const { version, expectedCommit, branch, packageName } = inputs(input, settings);
    const tagRef = `refs/tags/v${version}`, mainRef = `refs/heads/${branch}`, peelRef = `${tagRef}^{}`;
    const refs = [mainRef, tagRef, peelRef], workspace = mkdtempSync(join(tmpdir(), 'arc-release-evidence-'));
    const deadline = Date.now() + 70_000, env = isolatedEnv(workspace);
    const release = { version, expectedCommit, tag: `v${version}` };
    let remote, main;
    const result = (status, reason, extra = {}) => ({ toolId: "git-release-observation", schemaVersion: 1, checkedAt: new Date().toISOString(), status, reason, scope, ...(remote ? { remote } : {}), release: { ...release }, ...(main ? { main: { ...main } } : {}), ...extra });
    const cmd = (args, cwd = workspace) => run([...gitFlags, ...args], { cwd, env, workspace, deadline });
    async function advertisement() {
      const p = await cmd(['ls-remote', '--exit-code', remote, ...refs]);
      if (p.failure || (p.code !== 0 && p.code !== 2)) return null;
      return parseAdvertisement(p.stdout, refs);
    }
    try {
      if (settings.remote !== undefined) remote = publicRemote(settings.remote);
      else {
        if (typeof context?.projectDir !== 'string' || !context.projectDir) return result('unavailable', 'project-origin-unconfigured');
        const origin = await cmd(['config', '--local', '--no-includes', '--get', 'remote.origin.url'], context.projectDir);
        if (origin.code !== 0 || origin.failure) return result('unavailable', 'project-origin-unavailable');
        try { remote = originAddress(origin.stdout.trim()); }
        catch { return result('unavailable', 'unsupported-project-origin'); }
      }
      if ((await cmd(['check-ref-format', mainRef])).code !== 0) throw new TypeError('Invalid Git branch ref');
      const observed = await advertisement();
      if (!observed) return result('unavailable', 'remote-advertisement-unavailable');
      if (observed[mainRef]) main = { branch, commit: observed[mainRef], manifestVersion: null, packageName: null };
      if (observed[tagRef]) Object.assign(release, { tagObject: observed[tagRef], commit: observed[peelRef] ?? observed[tagRef] });
      const confirm = async (status, reason) => {
        const latest = await advertisement();
        if (!latest) return result('unavailable', 'remote-recheck-unavailable');
        if (snapshotKey(latest, refs) !== snapshotKey(observed, refs)) return result('unavailable', 'remote-snapshot-changed');
        return result(status, reason);
      };
      if (!main && !observed[tagRef]) return await confirm('missing', 'exact-remote-tag-absent');
      if (!main) return await confirm('mismatch', 'remote-branch-absent');
      const objectFormat = main.commit.length === 64 ? 'sha256' : 'sha1';
      if ((await cmd(['init', '-q', '--object-format=' + objectFormat])).code !== 0 ||
          (await cmd(['remote', 'add', 'origin', remote])).code !== 0 ||
          (await cmd(['config', '--local', 'remote.origin.promisor', 'true'])).code !== 0 ||
          (await cmd(['config', '--local', 'remote.origin.partialclonefilter', 'blob:none'])).code !== 0)
        return result('unavailable', 'clean-client-initialization-failed');
      const localMain = 'refs/remotes/observed/main';
      const specs = [`${mainRef}:${localMain}`, ...(observed[tagRef] ? [`${tagRef}:${tagRef}`] : [])];
      const fetched = await cmd(['fetch', '-q', '--atomic', '--no-tags', '--filter=blob:none', 'origin', ...specs]);
      if (fetched.code !== 0 || fetched.failure) return result('unavailable', 'remote-snapshot-fetch-failed');
      const mainHead = await cmd(['rev-parse', '--verify', localMain]);
      if (mainHead.code !== 0 || mainHead.stdout.trim() !== main.commit) return result('unavailable', 'remote-snapshot-changed');
      // Inspect a tree entry separately from its contents: blob:none can require a
      // network fetch on read. A missing path and an unavailable blob are not the same fact.
      async function readManifest(commit) {
        const tree = await cmd(['ls-tree', commit, '--', 'package.json']);
        if (tree.failure || tree.code !== 0) return { state: 'unavailable' };
        if (!tree.stdout.trim()) return { state: 'absent' };
        const entry = /^(100644|100755) blob ([0-9a-f]{40}|[0-9a-f]{64})\tpackage\.json$/.exec(tree.stdout.trim());
        if (!entry) return { state: 'invalid' };
        const blob = await cmd(['cat-file', 'blob', entry[2]]);
        if (blob.failure || blob.code !== 0) return { state: 'unavailable' };
        const data = manifest(blob);
        return data ? { state: 'available', data } : { state: 'invalid' };
      }
      const mainManifest = await readManifest(main.commit);
      main.manifestState = mainManifest.state;
      if (mainManifest.data) { main.manifestVersion = mainManifest.data.version; main.packageName = mainManifest.data.name; }
      // An absent tag and the version that main currently exposes are independent facts.
      if (!observed[tagRef]) return await confirm('missing', 'exact-remote-tag-absent');
      const [tagObject, peeled, tagType] = await Promise.all([
        cmd(['rev-parse', '--verify', tagRef]), cmd(['rev-parse', '--verify', `${tagRef}^{commit}`]), cmd(['cat-file', '-t', tagRef])]);
      if ([tagObject, tagType].some(p => p.code !== 0)) return result('unavailable', 'fetched-ref-inspection-failed');
      if (tagObject.stdout.trim() !== observed[tagRef]) return result('unavailable','remote-snapshot-changed');
      if (peeled.code !== 0) return await confirm('mismatch', 'remote-tag-not-commit');
      if (peeled.stdout.trim() !== release.commit) return await confirm('mismatch', 'remote-tag-peel-mismatch');
      release.tagKind = tagType.stdout.trim() === 'tag' ? 'annotated' : 'lightweight';
      const tagManifest = await readManifest(release.commit);
      if (tagManifest.state === 'unavailable') return result('unavailable', 'release-manifest-unavailable');
      release.manifestState = tagManifest.state;
      const pkg = tagManifest.data;
      release.manifestVersion = pkg?.version ?? null; release.packageName = pkg?.name ?? null;
      if (release.commit !== expectedCommit) return await confirm('mismatch', 'remote-tag-commit-mismatch');
      if (mainManifest.state === 'unavailable') return result('unavailable', 'main-manifest-unavailable');
      if (!pkg || pkg.version !== version) return await confirm('mismatch', 'release-manifest-version-mismatch');
      if (packageName !== undefined && pkg.name !== packageName) return await confirm('mismatch', 'release-manifest-package-name-mismatch');
      const ancestry = await cmd(['merge-base', '--is-ancestor', release.commit, main.commit]);
      if (ancestry.code === 1 && !ancestry.failure) return await confirm('mismatch', 'release-not-on-remote-branch');
      if (ancestry.code !== 0 || ancestry.failure) return result('unavailable', 'remote-ancestry-check-failed');
      return await confirm('observed', 'remote-tag-commit-manifest-and-ancestry-verified');
    } finally { rmSync(workspace, { recursive: true, force: true }); }
  }
  return {
    observe: read,
    async verify(input, context) {
      const receipt = await read(input, context);
      return { toolId: 'git-release-claim', schemaVersion: 1, verdict: receipt.status === 'observed' ? 'eligible' : 'hold', scope, limitations: ['Does not establish npm registry publication, installation, runtime behavior or arc acceptance.'], receipt };
    },
  };
}
export const { observe, verify } = _withGit(nativeGit);
