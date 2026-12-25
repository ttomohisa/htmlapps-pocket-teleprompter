function expandAboutSource() {
  const script = "$t=[IO.File]::ReadAllText((Join-Path $PWD 'src/index.template.html'));" +
    "$s=& ./scripts/expand-app-info.ps1 -Template $t;" +
    "[Console]::Write([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($s)))";
  const bytes = require('node:child_process').execFileSync('pwsh', ['-NoProfile','-Command',script],
    {cwd: root, encoding:'utf8', maxBuffer: 12 * 1024 * 1024});
  return Buffer.from(bytes, 'base64').toString('utf8');
}

function normalizeAboutBuild(value) {
  return value.replace(/ data-built="\d{4}-\d\d-\d\d \d\d:\d\d UTC" data-revision="(?:[a-f0-9]{40})?"/g, ' data-built="BUILD_TIME" data-revision=""')
    .replace(/(https:\/\/github\.com\/ttomohisa\/htmlapps-pocket-teleprompter)\/tree\/[0-9a-f]{40}(?=["<])/g, '$1')
    .replace(/(<span data-bk-en>Built<\/span><\/dt><dd>)\d{4}-\d\d-\d\d \d\d:\d\d UTC<\/dd>/g, '$1BUILD_TIME</dd>');
}

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const source = read('src/index.template.html');

// CSS/markup contracts catch removal of the sizing fix. Native geometry,
// scrolling and keyboard behavior are checked separately in VERIFY_OFFLINE.md.
function declarations(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = source.match(new RegExp(`${escaped}\\{([^}]+)\\}`));
  assert.ok(match, `Missing rule: ${selector}`);
  return match[1];
}

test('open Help uses remaining dialog space instead of a separate viewport height', () => {
  const dialog = declarations('#helpDialog[open]');
  assert.match(dialog, /display:flex(?:;|$)/);
  assert.match(dialog, /flex-direction:column(?:;|$)/);
  assert.match(declarations('#helpDialog .dialog-header'), /flex:0 0 auto(?:;|$)/);
  const body = declarations('#helpDialog .dialog-body');
  assert.match(body, /flex:1 1 auto(?:;|$)/);
  assert.match(body, /min-height:0(?:;|$)/);
  assert.match(body, /max-height:none(?:;|$)/);
  assert.match(declarations('.dialog-body'), /overflow:auto(?:;|$)/);
  assert.doesNotMatch(source, /#helpDialog\{[^}]*display:flex/,
    'A closed native dialog must remain hidden');
});

test('Help scroll region is named, keyboard-focusable and has a visible focus cue', () => {
  const help = source.match(/<dialog id="helpDialog"[\s\S]*?<\/dialog>/)[0];
  const body = help.match(/<div class="dialog-body"[^>]*>/)[0];
  assert.match(body, /tabindex="0"/);
  assert.match(body, /role="region"/);
  assert.match(body, /aria-labelledby="helpTitle"/);
  assert.match(declarations('#helpDialog .dialog-body:focus-visible'), /outline:3px solid/);
  assert.match(help, /data-close-dialog="helpDialog"/);
  assert.match(help, /data-i18n="helpLimit3"/);
});

test('local-processing badge uses the reference shield-check geometry', () => {
  // Reference: https://browser-kitty.com/apps/pdf-fill-sign.html (2026-10-09).
  const badge = source.match(/<div class="privacy-badge">([\s\S]*?)<\/div>/)[1];
  const svg = badge.match(/<svg[\s\S]*?<\/svg>/)[0];
  assert.match(svg, /viewBox="0 0 24 24"/);
  assert.match(svg, /fill="none"/);
  assert.match(svg, /stroke="currentColor"/);
  assert.match(svg, /stroke-width="1\.9"/);
  assert.match(svg, /stroke-linecap="round"/);
  assert.match(svg, /stroke-linejoin="round"/);
  assert.match(svg, /aria-hidden="true"/);
  const paths = [...svg.matchAll(/<path d="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(paths, ['M12 3 5 6v5c0 4.6 2.8 8 7 10 4.2-2 7-5.4 7-10V6z', 'm9 12 2 2 4-5']);
  assert.match(badge, /data-i18n="localOnly"/);
});

test('readable, root and compressed releases carry the source Help and badge markup/styles', () => {
  const readable = read('dist/index.html');
  const wrapper = read('dist/index.self-extract.html');
  const decoded = zlib.gunzipSync(Buffer.from(wrapper.match(/const b='([^']+)'/)[1], 'base64')).toString('utf8');
  const ui = html => normalizeAboutBuild(html.slice(0, html.indexOf('<script id="appConfig"')));
  for (const html of [readable, read('pocket-teleprompter.html'), decoded]) {
    assert.equal(ui(html), ui(expandAboutSource()));
  }
});


test('native modal dialogs lock both page scroll containers only while modal', () => {
  assert.match(declarations('html:has(dialog:modal),body:has(dialog:modal)'), /overflow:hidden(?:;|$)/);
  assert.doesNotMatch(source, /(?:html|body)\s*\{[^}]*overflow:hidden/);
});

test('Help omits internal layout and focus audit prose', () => {
  assert.doesNotMatch(source, /ダイアログを開いている間は背景のスクロールが止まります。/);
  assert.doesNotMatch(source, /Background scrolling is paused while a dialog is open\./);
});

test('reader keeps its independent body overflow lifecycle', () => {
  assert.match(source, /document\.body\.style\.overflow='hidden';prepareReader\(\)/);
  assert.match(source, /updateReaderLabels\(\);document\.body\.style\.overflow='';/);
});

function phoneCss(css, width) {
  const marker = `@media(max-width:${width}px)`;
  const start = css.indexOf(marker);
  assert.ok(start >= 0, `Existing phone breakpoint must remain: ${width}px`);
  const opening = css.indexOf('{', start);
  let depth = 1;
  for (let end = opening + 1; end < css.length; end++) {
    if (css[end] === '{') depth++;
    if (css[end] === '}' && --depth === 0) return css.slice(opening + 1, end);
  }
  assert.fail('Unclosed phone breakpoint');
}

test('compact phone layouts hide only the informational footer, not the Start action', () => {
  const css = source.match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.match(phoneCss(css, 520), /(?:^|})footer\{[^}]*display:none(?:;|})/);
  assert.doesNotMatch(phoneCss(css, 820), /(?:^|})footer\{[^}]*display:none/);
  assert.doesNotMatch(css.slice(0, css.indexOf('@media')), /(?:^|})footer\{[^}]*display:none/);
  assert.match(phoneCss(css, 820), /\.start-card\{[^}]*position:fixed/);
  assert.doesNotMatch(phoneCss(css, 520), /\.start-card\{[^}]*display:none/);
  assert.doesNotMatch(source.match(/<footer\b[^>]*>[\s\S]*?<\/footer>/)[0], /<(?:button|input|select)\b/);
});

test('the single purpose line explains the teleprompter without a hero headline or repeated privacy promise', () => {
  const intro = source.match(/<div class="page-intro">([\s\S]*?)<div class="privacy-badge">/)[1];
  assert.doesNotMatch(intro, /<h[1-6]\b|pageTitle/);
  assert.match(intro, /data-i18n="pageLead"/);
  assert.match(intro, /原稿を自動スクロール[^。]*カード送り/);
  assert.match(source, /Auto-scroll a script[^.]*card by card\./);
  assert.doesNotMatch(intro, /外部へ送信されません/);
  assert.doesNotMatch(source.match(/<header[\s\S]*?<\/header>/)[0], /data-i18n="brandMeta"/);
});

test('desktop begins above settings and the existing mobile start remains fixed', () => {
  const aside = source.match(/<aside class="control-panel"[\s\S]*?<\/aside>/)[0];
  assert.ok(aside.indexOf('class="card start-card"') < aside.indexOf('class="card settings-card"'));
  const css = source.match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.match(phoneCss(css, 820), /\.start-card\{[^}]*position:fixed/);
  assert.match(phoneCss(css, 820), /\.privacy-badge\{display:none\}/);
});

test('opening a text file stays by the editor heading while downloading is collapsed', () => {
  const editor = source.match(/<section class="card editor-card"[\s\S]*?<\/section>/)[0];
  const heading = editor.match(/<div class="editor-heading">([\s\S]*?)<\/div>/)[1];
  assert.match(heading, /id="openTextButton"/);
  assert.match(heading, /id="textFileInput"/);
  assert.match(editor, /<details class="download-details" id="downloadDetails"><summary data-i18n="downloadScript">テキストを保存<\/summary>/);
  assert.doesNotMatch(editor, /id="downloadDetails"[^>]*\bopen\b/);
  assert.ok(editor.indexOf('id="downloadDetails"') > editor.indexOf('id="scriptInput"'));
  assert.match(editor, /id="fileNameInput"/);
  assert.match(editor, /id="saveTextButton"/);
  assert.doesNotMatch(source, /id="paceModeHelp"|id="fontSizeHelp"|aria-describedby="(?:paceModeHelp|fontSizeHelp)"/);
});

test('Help ends with a closed native About and keyboard clicks are not mistaken for its backdrop', () => {
  const help = source.match(/<dialog id="helpDialog"[\s\S]*?<\/dialog>/)[0];
  assert.match(help, /<details data-bk-about class="build-details">[\s\S]*?<\/details>\s*(?:<!--\s*APP:HELP:END\s*-->\s*)?<\/div>\s*<\/dialog>$/);
  assert.match(help, /id="buildVersion"/);
  assert.match(help, /<time id="builtAt"/);
  assert.match(help, /MIT License/);
  assert.doesNotMatch(help, /<details data-bk-about class="build-details"[^>]*\bopen\b/);
  assert.match(source, /(?:\$\('helpDialog'\)|helpDialog)\.addEventListener\('click',\s*(?:event|e)\s*=>\s*\{[^{}]*?(?:target\s*!==|target\s*===)/);
});
