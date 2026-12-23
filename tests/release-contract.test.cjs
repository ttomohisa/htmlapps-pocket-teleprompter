'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {prepare, publish} = require('../.github/scripts/release.cjs');

const version = '1.1.0', tag = 'v' + version;
const sha = 'a'.repeat(40), before = 'b'.repeat(40), tip = 'c'.repeat(40);
const context = {repo:{owner:'ttomohisa', repo:'htmlapps-pocket-teleprompter'}, sha, eventName:'push', ref:'refs/heads/main', payload:{before}};
const fixtureFiles = {'index.html':Buffer.from('readable HTML'), 'index.self-extract.html':Buffer.from('self-extract HTML')};
const missing = () => { throw Object.assign(new Error('not found'), {status:404}); };
const release = () => ({tag_name:tag, draft:false, prerelease:false,
  assets:Object.entries(fixtureFiles).map(([name, data]) => ({
    name, state:'uploaded', size:data.length, digest:'sha256:' + createHash('sha256').update(data).digest('hex')
  }))});

function fixture(overrides = {}) {
  const s = {old:'1.0.6', main:sha, currentVersion:version, tagSha:null, release:null, writes:[], ...overrides};
  const github = {rest:{
    repos:{
      async getContent({path, ref}) {
        assert.equal(path, 'app.config.json');
        assert.ok([before, tip].includes(ref));
        const v = ref === before ? s.old : s.currentVersion;
        return {data:{encoding:'base64', content:Buffer.from(JSON.stringify({version:v})).toString('base64')}};
      },
      async getReleaseByTag({tag:tagToRead}) {
        assert.equal(tagToRead, tag);
        if (s.releaseError) throw s.releaseError;
        if (!s.release) missing();
        return {data:s.release};
      },
      async compareCommitsWithBasehead({basehead}) {
        assert.equal(basehead, sha + '...' + tip);
        return {data:{status:s.diverged ? 'diverged' : 'ahead', behind_by:s.diverged ? 1 : 0,
          merge_base_commit:{sha:s.diverged ? before : sha}}};
      },
      listReleases:'list'
    },
    git:{
      async getRef({ref}) {
        if (ref === 'heads/main') return {data:{ref:'refs/' + ref, object:{type:'commit', sha:s.main}}};
        assert.equal(ref, 'tags/' + tag);
        if (s.refError) throw s.refError;
        if (!s.tagSha) missing();
        return {data:{ref:'refs/' + ref, object:{type:s.peel ? 'tag' : 'commit', sha:s.tagSha}}};
      },
      async getTag({tag_sha}) {
        assert.equal(tag_sha, s.tagSha);
        return {data:{object:{type:'commit', sha:s.peel}}};
      },
      async createRef({ref, sha:target}) {
        s.writes.push([ref, target]);
        s.tagSha = s.moved ? before : target;
      }
    }
  }, async paginate(operation) {
    assert.equal(operation, 'list');
    return s.otherReleases || [];
  }};
  return {s, args:{github, context, version, readFile(path) {
    assert.match(path, /^dist\//);
    return fixtureFiles[path.slice(5)];
  }, run(program, argv) {
    assert.equal(program, 'gh');
    s.writes.push(argv);
    s.release = release();
    if (s.badUpload) s.release.assets[0].digest = 'sha256:' + '0'.repeat(64);
  }}};
}

test('one version bump publishes both existing basenames under the exact pushed SHA, and rerun is read-only', async () => {
  const {s, args} = fixture();
  assert.equal(await prepare(args), tag);
  await publish(args);
  assert.deepEqual(s.writes[0], ['refs/tags/' + tag, sha]);
  const [verb, action, assetTag, readable, selfExtract] = s.writes[1];
  assert.deepEqual([verb, action, assetTag], ['release','create',tag]);
  assert.equal(readable, 'dist/index.html#pocket-teleprompter-v1.1.0.html');
  assert.equal(selfExtract, 'dist/index.self-extract.html#pocket-teleprompter-v1.1.0-self-extract.html');
  assert.ok(s.writes[1].includes('--verify-tag'));
  assert.equal(s.writes[1][s.writes[1].indexOf('--target') + 1], sha);
  assert.equal(await prepare(args), '');
  await publish(args);
  assert.equal(s.writes.length, 2);
});

test('a matching tag and both uploaded basenames are required; display labels are not basenames', async () => {
  const correct = release();
  assert.equal(await prepare(fixture({tagSha:before, peel:sha, release:correct}).args), '');
  for (const supplied of [
    {...correct, assets:correct.assets.slice(0,1)},
    {...correct, assets:correct.assets.map(a=>({...a,name:'pocket-teleprompter-' + tag + '.html'}))}
  ]) {
    await assert.rejects(prepare(fixture({tagSha:sha, release:supplied}).args));
  }
  await assert.rejects(prepare(fixture({tagSha:before, release:correct}).args), /Refusing to move/);
  await assert.rejects(prepare(fixture({release:correct}).args), /without its exact tag/);
});

test('only a stable version increase from main push qualifies; unchanged versions are skipped', async () => {
  const {s, args} = fixture({old:version});
  assert.equal(await prepare(args), '');
  await publish(args);
  s.old = '1.2.0';
  await assert.rejects(prepare(args), /must increase/);
  s.old = '1.0.6';
  await assert.rejects(prepare({...args, version:'1.1.0\n'}), /MAJOR/);
  for (const ctx of [{...context, ref:'refs/heads/topic'},{...context,eventName:'workflow_dispatch'},
    {...context,payload:{before,forced:true}}]) {
    await assert.rejects(prepare({...args, context:ctx}), /only a version increase/i);
  }
  assert.equal(s.writes.length, 0);
});

test('same-version main advances can still release the original SHA; branch rewrites/newer versions cannot', async () => {
  const {s, args} = fixture({main:tip});
  await publish(args);
  assert.deepEqual(s.writes[0], ['refs/tags/' + tag, sha]);
  for (const state of [{main:tip,diverged:true},{main:tip,currentVersion:'1.2.0'},
    {otherReleases:[{tag_name:'v1.2.0',draft:false,prerelease:false}]},
    {otherReleases:[{tag_name:tag,draft:true}]},
    {refError:{status:403}},{releaseError:{status:503}}]) {
    const f = fixture(state);
    await assert.rejects(publish(f.args));
    assert.equal(f.s.writes.length, 0);
  }
});

test('interrupted tag-only push can resume, but startup failure, tag races and uploaded byte mismatch fail closed', async () => {
  const existing = fixture({tagSha:sha});
  await publish(existing.args);
  assert.equal(existing.s.writes.length, 1);
  const race = fixture({moved:true});
  await assert.rejects(publish(race.args), /Refusing to move/);
  assert.equal(race.s.writes.length, 1);
  const bytes = fixture({badUpload:true});
  await assert.rejects(publish(bytes.args), /Upload digest mismatch/);
  const empty = fixture();
  await assert.rejects(publish({...empty.args, readFile:()=>Buffer.alloc(0)}), /Empty generated download/);
  assert.equal(empty.s.writes.length, 0);
});
