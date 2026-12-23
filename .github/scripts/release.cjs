'use strict';
const {readFileSync} = require('node:fs');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');

const shaFormat = /^[0-9a-f]{40}$/;
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const filenames = ['index.html', 'index.self-extract.html'];

function parts(version) {
  if (typeof version !== 'string' || !stable.test(version)) throw new Error('Expected MAJOR.MINOR.PATCH');
  return version.split('.').map(BigInt);
}

function compareVersions(a, b) {
  const left = parts(a), right = parts(b);
  for (let i = 0; i < left.length; i++) {
    if (left[i] !== right[i]) return left[i] < right[i] ? -1 : 1;
  }
  return 0;
}

async function lookup(promise) {
  try { return (await promise).data; }
  catch (e) { if (e.status === 404) return null; throw e; }
}

async function configAt({github, context}, sha) {
  const {data} = await github.rest.repos.getContent({...context.repo, path:'app.config.json', ref:sha});
  if (data.encoding !== 'base64' || typeof data.content !== 'string') throw new Error('Expected app.config.json at ' + sha);
  return JSON.parse(Buffer.from(data.content, 'base64').toString('utf8')).version;
}

async function tagExists({github, context}, tag) {
  const ref = 'tags/' + tag;
  const tagRef = await lookup(github.rest.git.getRef({...context.repo, ref}));
  if (!tagRef) return false;
  if (tagRef.ref !== 'refs/' + ref) throw new Error('Unexpected ref for ' + tag);
  let point = tagRef.object;
  if (point.type === 'tag') point = (await github.rest.git.getTag({...context.repo, tag_sha:point.sha})).data.object;
  if (point.type !== 'commit' || point.sha !== context.sha) throw new Error('Refusing to move ' + tag + ' from another commit');
  return true;
}

function verifyRelease(release, tag, checksums) {
  if (!release || release.tag_name !== tag || release.draft || release.prerelease || release.assets.length !== filenames.length) {
    throw new Error('Expected a published stable release with both HTML downloads: ' + tag);
  }
  // gh release create's path#label changes only the label, not the asset filename.
  for (const name of filenames) {
    const asset = release.assets.find(a => a.name === name);
    if (!asset || asset.state !== 'uploaded' || !(asset.size > 0)) throw new Error('Missing uploaded asset: ' + name);
    if (!/^sha256:[a-f0-9]{64}$/.test(asset.digest)) throw new Error('Missing asset digest: ' + name);
    if (checksums && asset.digest !== checksums[name]) throw new Error('Upload digest mismatch: ' + name);
  }
}

async function checkMain(args, version) {
  const {github, context} = args;
  const main = async () => {
    const {data} = await github.rest.git.getRef({...context.repo, ref:'heads/main'});
    if (data.ref !== 'refs/heads/main' || data.object.type !== 'commit' || !shaFormat.test(data.object.sha)) {
      throw new Error('Expected exact main branch ref');
    }
    return data.object.sha;
  };
  for (let attempt = 0; attempt < 3; attempt++) {
    const tip = await main();
    if (tip === context.sha) return;
    const {data} = await github.rest.repos.compareCommitsWithBasehead({
      ...context.repo, basehead:context.sha + '...' + tip, per_page:1
    });
    if (data.status !== 'ahead' || data.behind_by !== 0 || data.merge_base_commit?.sha !== context.sha) {
      throw new Error('Release commit is no longer on main');
    }
    if (await configAt(args, tip) !== version) throw new Error('A different version is now on main');
    if (await main() === tip) return;
  }
  throw new Error('Main kept changing; rerun the original merge job');
}

const getRelease = ({github, context}, tag) =>
  lookup(github.rest.repos.getReleaseByTag({...context.repo, tag}));

async function prepare(args) {
  const {context, version = require('../../app.config.json').version} = args;
  const before = context.payload.before;
  if (context.eventName !== 'push' || context.ref !== 'refs/heads/main' || context.payload.forced ||
      !shaFormat.test(context.sha) || !shaFormat.test(before) || /^0+$/.test(before)) {
    throw new Error('Only a version increase on an exact main push can be released');
  }
  const delta = compareVersions(version, await configAt(args, before));
  if (delta === 0) return '';
  if (delta < 0) throw new Error('Release version must increase');
  const tag = 'v' + version;
  const tagged = await tagExists(args, tag);
  const existing = await getRelease(args, tag);
  if (!existing) return tag;
  if (!tagged) throw new Error('Release exists without its exact tag');
  verifyRelease(existing, tag);
  return '';
}

async function publish(args) {
  const {github, context, readFile = readFileSync, run = execFileSync} = args;
  const tag = await prepare(args);
  if (!tag) return;
  const version = tag.slice(1);
  const paths = filenames.map(name => 'dist/' + name);
  const checksums = Object.fromEntries(paths.map((path, i) => {
    const bytes = readFile(path);
    if (!bytes.length) throw new Error('Empty generated download: ' + path);
    return [filenames[i], 'sha256:' + createHash('sha256').update(bytes).digest('hex')];
  }));
  const all = await github.paginate(github.rest.repos.listReleases, {...context.repo, per_page:100});
  if (all.some(r => r.tag_name === tag)) throw new Error('Review the existing release or draft for ' + tag);
  if (all.some(r => !r.draft && !r.prerelease && typeof r.tag_name === 'string' &&
      r.tag_name.startsWith('v') && stable.test(r.tag_name.slice(1)) && compareVersions(r.tag_name.slice(1), version) > 0)) {
    throw new Error('A newer stable release has already been published');
  }
  await checkMain(args, version);
  if (!await tagExists(args, tag)) {
    await github.rest.git.createRef({...context.repo, ref:'refs/tags/' + tag, sha:context.sha});
  }
  if (!await tagExists(args, tag)) throw new Error('Exact release tag not found');
  await checkMain(args, version);
  run('gh', ['release', 'create', tag, paths[0] + '#pocket-teleprompter-' + tag + '.html',
    paths[1] + '#pocket-teleprompter-' + tag + '-self-extract.html',
    '--repo', context.repo.owner + '/' + context.repo.repo, '--verify-tag', '--target', context.sha,
    '--title', 'Pocket Teleprompter ' + tag, '--generate-notes'], {stdio:'inherit'});
  if (!await tagExists(args, tag)) throw new Error('Published tag not found');
  verifyRelease(await getRelease(args, tag), tag, checksums);
}

module.exports = {prepare, publish};
