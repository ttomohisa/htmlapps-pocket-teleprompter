// Source/release contracts; native geometry is checked separately in browser QA.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const root = path.resolve(__dirname, '..');
const targets = process.argv.includes('--source-only') ? ['src/index.template.html'] :
  ['src/index.template.html', 'dist/index.html', 'dist/index.self-extract.html', 'pocket-teleprompter.html'];
for (const target of targets) {
  let html = fs.readFileSync(path.join(root, target), 'utf8');
  if (target.includes('self-extract') && !html.includes('class="brand-name"')) {
    const payload = html.match(/<script\b[^>]*id="self-extract-payload"[^>]*>([\s\S]*?)<\/script>/)?.[1]
      || html.match(/['"](H4sI[A-Za-z0-9+/=]+)['"]/)?.[1];
    assert.ok(payload, target + ': gzip payload exists');
    html = zlib.gunzipSync(Buffer.from(payload.trim(), 'base64')).toString('utf8');
  }
  const header = html.match(/<header[\s\S]*?<\/header>/)?.[0];
  assert.ok(header, target + ': contains a header');
  assert.match(header, /id="brandName"/, target + ': common brand title hook');
  assert.doesNotMatch(header, /(?:version-badge|versionBadge|footerVersion|buildVersion)/, target + ': no header version');
  assert.match(html, /<footer[\s\S]*?id="footerVersion"[\s\S]*?<\/footer>/, target + ': desktop footer version');
  const help = html.match(/<dialog id="helpDialog"[\s\S]*?<\/dialog>/)?.[0];
  assert.match(help, /<details data-bk-about class="build-details">[\s\S]*?id="buildVersion"/, target + ': version in native About');
  assert.match(help, /<time id="builtAt"(?:\s|>)/, target + ': actual build timestamp has a time element');
  assert.match(help, /MIT License/, target + ': About license');
  console.log('PASS header UI: ' + target);
}
