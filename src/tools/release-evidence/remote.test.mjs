import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { _withGit, observe, verify } from './remote.mjs';

const publicAddress = 'https://github.com/fixture/release.git';
function git(cwd, ...args) {
  const p = spawnSync('git', args, { cwd, encoding: 'utf8' });
  assert.equal(p.status, 0, `${args.join(' ')}\n${p.stderr}`);
  return p.stdout.trim();
}
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'arc-release-fixture-')), bare = join(root, 'published.git'), writer = join(root, 'writer');
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(writer); git(root, 'init', '--bare', '--initial-branch=main', '-q', bare);
  git(bare, 'config', 'uploadpack.allowFilter', 'true'); git(bare, 'config', 'uploadpack.allowAnySHA1InWant', 'true');
  git(writer, 'init', '--initial-branch=main', '-q'); git(writer, 'config', 'user.name', 'Local fixture'); git(writer, 'config', 'user.email', 'fixture@example.invalid');
  git(writer, 'config', 'remote.origin.url', publicAddress);
  const bump = version => { writeFileSync(join(writer, 'package.json'), JSON.stringify({ name: 'fixture-release', version }) + '\n'); git(writer, 'add', 'package.json'); git(writer, 'commit', '-qm', version); return git(writer, 'rev-parse', 'HEAD'); };
  const push = (...refs) => git(writer, 'push', '-q', bare, ...refs);
  const tag = (version, commit, annotated = false) => git(writer, 'tag', ...(annotated ? ['-a', '-m', 'fixture annotated tag'] : []), `v${version}`, commit);
  const calls = [], workspaces = new Set();
  // The trusted test harness translates exactly the fake HTTPS address to a local bare remote.
  // Production observe/verify have no such transport setting.
  const runner = (args, options) => {
    calls.push([...args]); workspaces.add(options.workspace);
    const translated = args.map(arg => arg === publicAddress ? bare : arg);
    const p = spawnSync('git', ['-c', 'protocol.file.allow=always', ...translated], { cwd: options.cwd, env: options.env, encoding: 'utf8', timeout: 20_000, maxBuffer: 1024 * 1024 });
    return { code: p.status, stdout: p.stdout ?? '', ...(p.error ? { failure: 'fixture-runner-failed' } : {}) };
  };
  const api = _withGit(runner), context = { projectDir: writer, settings: { remote: publicAddress, packageName: 'fixture-release' } };
  return { root, bare, writer, bump, push, tag, api, context, calls, workspaces, runner };
}

test('release source observation and gate against a real disposable Git remote', { timeout: 30000 }, async t => {
  const { root, bare, writer, bump, push, tag, api, context, calls, workspaces, runner } = fixture(t);
  const read = async (version, expectedCommit, status, reason, custom = context) => {
    const receipt = await api.observe({ version, expectedCommit }, custom);
    assert.equal(receipt.status, status, JSON.stringify(receipt)); assert.equal(receipt.reason, reason);
    assert.ok(Date.parse(receipt.checkedAt)); assert.equal(receipt.remote, publicAddress);
    assert.equal(receipt.scope, 'git-source-release'); assert.equal(receipt.toolId, 'git-release-observation');
    return receipt;
  };
  const old = bump('1.0.0'); push('main');
  const first = bump('1.1.0'); tag('1.1.0', first);
  const localOnly = await read('1.1.0', first, 'missing', 'exact-remote-tag-absent');
  assert.equal(localOnly.main.manifestVersion,'1.0.0');assert.equal(localOnly.main.commit,old);
  await read('1.0.0', old, 'missing', 'exact-remote-tag-absent');
  push('main', 'refs/tags/v1.1.0');
  const light = await read('1.1.0', first, 'observed', 'remote-tag-commit-manifest-and-ancestry-verified');
  assert.equal(light.release.tagKind, 'lightweight'); assert.equal(light.release.tagObject, first); assert.equal(light.main.manifestVersion, '1.1.0');
  const second = bump('1.2.0'); tag('1.2.0', second, true); push('main','refs/tags/v1.2.0');
  const annotated = await read('1.2.0', second, 'observed', 'remote-tag-commit-manifest-and-ancestry-verified');
  assert.equal(annotated.release.tagKind, 'annotated'); assert.notEqual(annotated.release.tagObject, second); assert.equal(annotated.release.commit, second);
  const wrong = await read('1.2.0', first, 'mismatch', 'remote-tag-commit-mismatch');
  assert.equal(wrong.release.manifestVersion,'1.2.0');assert.equal(wrong.main.manifestVersion,'1.2.0');
  tag('9.9.9', second); push('refs/tags/v9.9.9');
  await read('9.9.9', second, 'mismatch', 'release-manifest-version-mismatch');
  await read('1.2.0', second, 'mismatch', 'release-manifest-package-name-mismatch', {...context, settings:{...context.settings,packageName:'wrong'}});
  const later = bump('1.3.0');push('main');
  const previous = await read('1.2.0', second, 'observed', 'remote-tag-commit-manifest-and-ancestry-verified');
  assert.equal(previous.main.commit,later);assert.equal(previous.main.manifestVersion,'1.3.0');
  // Derive only origin address; writer's local version is 1.3, expected release remains 1.2.
  await read('1.2.0', second, 'observed', 'remote-tag-commit-manifest-and-ancestry-verified', { projectDir:writer,settings:{} });
  git(writer,'config','remote.origin.url','git@github.com:fixture/release.git');
  const fromSshAddress = await read('1.2.0',second,'observed','remote-tag-commit-manifest-and-ancestry-verified',{projectDir:writer,settings:{}});
  assert.equal(fromSshAddress.remote,publicAddress);
  git(writer,'config','remote.origin.url','file:///not-a-public-github-repo');
  assert.equal((await api.observe({version:'1.2.0',expectedCommit:second},{projectDir:writer,settings:{}})).reason,'unsupported-project-origin');
  git(writer,'config','remote.origin.url',publicAddress);
  const sanitized = await read('1.2.0', second, 'observed','remote-tag-commit-manifest-and-ancestry-verified',{settings:{remote:'https://demo:secret@github.com/fixture/release.git'}});
  assert.ok(!JSON.stringify(sanitized).includes('secret'));assert.ok(!JSON.stringify(calls).includes('secret'));
  writeFileSync(join(writer,'package.json'),JSON.stringify({name:'fixture-release',version:'2.0.0'})+'\n');git(writer,'add','package.json');
  const orphan = git(writer,'commit-tree',git(writer,'write-tree'),'-m','fixture orphan');tag('2.0.0',orphan);push('refs/tags/v2.0.0');
  await read('2.0.0',orphan,'mismatch','release-not-on-remote-branch');
  const missingRemote = _withGit((args, opt) => runner(args.map(x => x === publicAddress ? join(root,'unavailable.git') : x),opt));
  assert.equal((await missingRemote.observe({version:'1.2.0',expectedCommit:second},context)).status,'unavailable');
  // Simulate a later lazy fetch failure only for the already located release manifest blob.
  let blobs=0;
  const unavailableBlob = _withGit((args,opt)=>{ if(args.includes('cat-file') && args.includes('blob') && ++blobs===2) return {code:128,stdout:''}; return runner(args,opt); });
  const unavailable = await unavailableBlob.observe({version:'1.2.0',expectedCommit:second},context);
  assert.equal(unavailable.status,'unavailable');assert.equal(unavailable.reason,'release-manifest-unavailable');
  const decision = await api.verify({version:'1.2.0',expectedCommit:second},context);
  assert.equal(decision.verdict,'eligible');assert.equal(decision.receipt.status,'observed');assert.equal(decision.scope,'git-source-release');
  // A stale successful observation is not gate authority. Delete only the synthetic remote tag.
  push(':refs/tags/v1.2.0');
  const hold = await api.verify({version:'1.2.0',expectedCommit:second,status:'observed',receipt:decision.receipt},context);
  assert.equal(hold.verdict,'hold');assert.equal(hold.receipt.status,'missing');
  // Change a bound ref between advertisements; this observation must not assert eligibility or absence.
  let adverts=0;
  const moved = _withGit((args,opt)=>{ if(args.includes('ls-remote') && ++adverts===2) push(':refs/tags/v1.1.0'); return runner(args,opt); });
  const race=await moved.observe({version:'1.1.0',expectedCommit:first},context);
  assert.equal(race.status,'unavailable');assert.equal(race.reason,'remote-snapshot-changed');
  for(const workspace of workspaces) assert.equal(existsSync(workspace),false,`cleanup ${workspace}`);
});

test('public tool rejects unsafe locators and invalid release input before any network transport', async () => {
  const input={version:'1.2.0',expectedCommit:'a'.repeat(40)};
  for (const remote of ['file:///tmp/x','ssh://github.com/fixture/release','http://github.com/fixture/release','https://github.com.evil.example/fixture/release','https://github.com@evil.example/fixture/release','https://github.com/fixture/release?#x','https://github.com/fixture/release?x=3'])
    await assert.rejects(observe(input,{settings:{remote}}),TypeError);
  for (const version of ['v1.2.0','1.2','01.2.0','^1.2.0','1.2.0\n']) await assert.rejects(verify({...input,version},{settings:{remote:publicAddress}}),TypeError);
  for (const expectedCommit of ['a'.repeat(39),'A'.repeat(40),'a'.repeat(65),'refs/heads/main']) await assert.rejects(observe({...input,expectedCommit},{settings:{remote:publicAddress}}),TypeError);
  const noOrigin=await observe(input,{settings:{}});assert.equal(noOrigin.status,'unavailable');
});

test('bounded observation allows real main fast-forwards before fetch and before tag recheck', { timeout: 30000 }, async t => {
  const { bare, writer, bump, push, tag, runner, context, calls } = fixture(t);
  const release = bump('1.0.0'); tag('1.0.0',release,true); push('main','refs/tags/v1.0.0');
  const atFetch = bump('1.1.0'); const afterFetch = bump('1.2.0');
  let adverts = 0;
  const api = _withGit((args,opt)=>{
    if(args.includes('ls-remote')) {
      if(++adverts===1) {
        const response = runner(args,opt);
        push(atFetch+':refs/heads/main');
        return response;
      }
      // This is a genuine remote read after branch advancement, not a mock receipt.
      push(afterFetch+':refs/heads/main');
      assert.ok(!args.includes('refs/heads/main'), 'final read concerns only the tag');
    }
    return runner(args,opt);
  });
  const result = await api.verify({version:'1.0.0',expectedCommit:release},context);
  assert.equal(result.verdict,'eligible',JSON.stringify(result));
  const {receipt} = result, {snapshot} = receipt;
  assert.equal(snapshot.advertisement.mainCommit,release);
  assert.equal(snapshot.fetch.mainCommit,atFetch);
  assert.equal(receipt.main.commit,atFetch);
  assert.equal(receipt.main.manifestVersion,'1.1.0');
  assert.equal(git(bare,'rev-parse','refs/heads/main'),afterFetch);
  assert.equal(snapshot.advertisement.tagObject,snapshot.fetch.tagObject);
  assert.equal(snapshot.tagRecheck.tagObject,snapshot.fetch.tagObject);
  assert.equal(snapshot.tagRecheck.tagCommit,release);
  assert.equal(snapshot.ancestorOfFetchedMain,true);
  for(const phase of [snapshot.advertisement,snapshot.fetch,snapshot.tagRecheck]){
    assert.ok(Date.parse(phase.startedAt)>0); assert.ok(Date.parse(phase.startedAt)<=Date.parse(phase.finishedAt));
  }
  assert.ok(snapshot.advertisement.finishedAt<=snapshot.fetch.startedAt);
  assert.ok(snapshot.fetch.finishedAt<=snapshot.tagRecheck.startedAt);
  const bulk = calls.filter(args=>args.includes('fetch')&&args.includes('--no-write-fetch-head'));
  assert.equal(bulk.length,1);
  assert.equal(bulk[0].filter(x=>/^[0-9a-f]{40}$/.test(x)).length,2);
});

test('same peeled commit is not the same tag binding: actual rebind and disappearance hold', { timeout:30000 }, async t=>{
  const { writer, bump, push, tag, runner, context }=fixture(t);
  const release=bump('1.0.0'); tag('1.0.0',release,true); push('main','refs/tags/v1.0.0');
  const rebind=message=>{git(writer,'tag','-f','-a','-m',message,'v1.0.0',release);push('+refs/tags/v1.0.0');};
  const input={version:'1.0.0',expectedCommit:release};
  let adverts=0;
  const beforeFetch=_withGit((args,opt)=>{
    const response=runner(args,opt);
    if(args.includes('ls-remote')&&++adverts===1) rebind('different annotated object before fetch');
    return response;
  });
  const before=await beforeFetch.verify(input,context);
  assert.equal(before.verdict,'hold');assert.equal(before.receipt.status,'unavailable');
  assert.notEqual(before.receipt.snapshot.fetch.tagObject,before.receipt.snapshot.advertisement.tagObject);
  adverts=0;
  const beforeRecheck=_withGit((args,opt)=>{
    if(args.includes('ls-remote')&&++adverts===2) rebind('different annotated object before tag recheck');
    return runner(args,opt);
  });
  const changed=await beforeRecheck.verify(input,context);
  assert.equal(changed.verdict,'hold');assert.equal(changed.receipt.status,'unavailable');
  assert.equal(changed.receipt.snapshot.fetch.tagCommit,changed.receipt.snapshot.tagRecheck.tagCommit);
  assert.notEqual(changed.receipt.snapshot.fetch.tagObject,changed.receipt.snapshot.tagRecheck.tagObject);
  adverts=0;
  const offlineRecheck=_withGit((args,opt)=>{
    if(args.includes('ls-remote')&&++adverts===2) return {code:128,stdout:''};
    return runner(args,opt);
  });
  const offline=await offlineRecheck.verify(input,context);
  assert.equal(offline.verdict,'hold');assert.equal(offline.receipt.reason,'remote-recheck-unavailable');
  assert.equal(offline.receipt.snapshot.tagRecheck.unavailable,true);
  adverts=0;
  const deleted=_withGit((args,opt)=>{
    if(args.includes('ls-remote')&&++adverts===2) push(':refs/tags/v1.0.0');
    return runner(args,opt);
  });
  const vanished=await deleted.verify(input,context);
  assert.equal(vanished.verdict,'hold');assert.equal(vanished.receipt.status,'unavailable');
  assert.equal(vanished.receipt.snapshot.tagRecheck.tagObject,null);
});
