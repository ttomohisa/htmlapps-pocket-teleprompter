'use strict';

// Run from the repository root after building. The page is offline; all scripts
// and files are synthetic. Optional OS features are tested as fallbacks.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const artifactDir = path.resolve(process.env.POCKET_BROWSER_ARTIFACTS || 'test-results/mobile-layout/workflows');
const byId = (page, id) => page.locator('#' + id);
const fixture = (name, contents) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(contents) });
const activeReader = page => page.locator('#readerView.open');
const playingReader = page => page.locator('#readerView.playing');
const normalizeTime = text => text.split(':').reduce((total, part) => total * 60 + Number(part), 0);
const elapsed = page => byId(page, 'elapsedDisplay').textContent().then(normalizeTime);
const scrolled = page => byId(page, 'readerScroller').evaluate(node => node.scrollTop);

async function setSwitch(page, id, checked) {
  const input = byId(page, id);
  // The actual click/tap target is the visible wrapping label; the input
  // itself is transparent and intentionally has no pointer hit area.
  if (await input.isChecked() !== checked) await page.locator('label.switch:has(#' + id + ')').click();
  assert.equal(await input.isChecked(), checked, id + ' follows its visible switch');
}

async function choose(page, file) {
  const promisedChooser = page.waitForEvent('filechooser');
  await byId(page, 'openTextButton').click();
  await (await promisedChooser).setFiles(file);
}

async function status(page, pattern) {
  await page.waitForFunction(({ source, flags }) =>
    new RegExp(source, flags).test(document.querySelector('#fileStatus').textContent),
  { source: pattern.source, flags: pattern.flags });
}

async function scriptFiles(page, lang, full) {
  const editor = byId(page, 'scriptInput');
  const dialog = byId(page, 'replaceDialog');
  const first = '初めまして。\n\nGood morning 🌿\nSpeaker notes.';
  assert.ok(await byId(page, 'downloadDetails').evaluate(element => !element.open));
  await choose(page, fixture('speech.txt', '\ufeff' + first.replace(/\n/g, '\r\n')));
  await status(page, lang === 'ja' ? /開きました/ : /opened/i);
  assert.equal(await editor.inputValue(), first);
  assert.equal(await byId(page, 'lineCount').innerText(), '4');
  assert.equal(await byId(page, 'charCount').innerText(), String([...first].length));

  const different = fixture('revision.txt', '別の原稿です。\rAnother version.');
  await choose(page, different);
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await editor.inputValue(), first);
  await status(page, lang === 'ja' ? /キャンセル/ : /canceled/i);

  const errors = [
    [fixture('draft.csv', 'not a .txt'), /\.txtファイル|Choose a \.txt/],
    [fixture('draft.txt', [0xc3, 0x28]), /UTF-8/],
    [fixture('binary.txt', 'sample\0text'), /UTF-8/],
    [fixture('empty.txt', '  \n\t '), /原稿がありません|contains no script/],
    [fixture('over-limit.txt', Buffer.alloc(1048577, 97)), /1 MiB/]
  ];
  for (const [file, error] of full ? errors : [errors[1]]) {
    await byId(page, 'textFileInput').setInputFiles(file);
    await status(page, error);
    assert.equal(await editor.inputValue(), first);
    assert.ok(await dialog.isHidden());
  }
  if (full) {
    const before = await byId(page, 'fileStatus').textContent();
    await byId(page, 'languageButton').click();
    assert.notEqual(await byId(page, 'fileStatus').textContent(), before);
    await byId(page, 'languageButton').click();
    assert.equal(await byId(page, 'fileStatus').textContent(), before);

    await page.evaluate(() => {
      const read = File.prototype.arrayBuffer;
      File.prototype.arrayBuffer = function () {
        if (this.name === 'slow.txt') return new Promise(resolve => { window.finishSlowTestRead = async () => resolve(await read.call(this)); });
        if (this.name === 'unreadable.txt') return Promise.reject(new Error('test-only file read error'));
        return read.call(this);
      };
    });
    await byId(page, 'textFileInput').setInputFiles(fixture('unreadable.txt', 'not empty'));
    await status(page, /読み込めませんでした|Could not read/);
    await byId(page, 'textFileInput').setInputFiles(fixture('slow.txt', 'Late file must not replace current text.'));
    await page.waitForFunction(() => typeof window.finishSlowTestRead === 'function');
    await editor.fill(first + '\nManual edit');
    await page.evaluate(() => window.finishSlowTestRead());
    await page.evaluate(() => new Promise(requestAnimationFrame));
    assert.ok(await dialog.isHidden());
    assert.equal(await editor.inputValue(), first + '\nManual edit');
  }

  await choose(page, different);
  await dialog.waitFor();
  await byId(page, 'replaceOk').click();
  const replacement = '別の原稿です。\nAnother version.';
  assert.equal(await editor.inputValue(), replacement);
  await choose(page, different);
  await status(page, /開きました|opened/);
  assert.ok(await dialog.isHidden(), 'identical file does not prompt to replace');

  await page.locator('#downloadDetails > summary').press('Enter');
  await byId(page, 'fileNameInput').fill('CON?.TXT');
  const downloading = page.waitForEvent('download');
  await byId(page, 'saveTextButton').click();
  const download = await downloading;
  assert.equal(download.suggestedFilename(), 'CON_.txt');
  assert.deepEqual(await fs.readFile(await download.path()), Buffer.from(replacement, 'utf8'));
  await status(page, /ダウンロード|download/);

  await byId(page, 'clearButton').click();
  await byId(page, 'confirmDialog').waitFor();
  await byId(page, 'confirmCancel').click();
  assert.equal(await editor.inputValue(), replacement);
  await page.reload();
  await editor.waitFor();
  assert.equal(await editor.inputValue(), replacement, 'accepted import persists after reload');
}

async function readerMode(page, lang, mobile, folder, complete) {
  const editor = byId(page, 'scriptInput');
  const reader = activeReader(page);
  const nav = byId(page, 'readerNavigation');
  const position = byId(page, 'readingPosition');
  const viewport = page.viewportSize();
  async function tap(x, y) {
    if (mobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  }
  const pauseName = lang === 'ja' ? '一時停止' : 'Pause';
  const resumeName = lang === 'ja' ? '再開' : 'Resume';
  const pause = byId(page, 'readerPause');

  // Suppress progressive enhancements for the ordinary file:// run.
  await setSwitch(page, 'wakeToggle', false);
  await setSwitch(page, 'fullscreenToggle', false);
  await setSwitch(page, 'countdownToggle', true);
  const script = Array.from({ length: 20 }, (_, index) => lang === 'ja'
    ? `第${index + 1}段落。録画用の原稿例です。\n読みやすい速さで練習します。`
    : `Section ${index + 1}. This is a rehearsal script.\nLeave a short pause between sentences.`).join('\n\n');
  await editor.fill(script);
  await byId(page, 'startButton').click();
  await page.locator('#countdownLayer.show').waitFor();
  assert.ok(await pause.isDisabled());
  assert.ok(await nav.isHidden());
  await byId(page, 'readerExit').click();
  await reader.waitFor({ state: 'hidden' });
  await setSwitch(page, 'countdownToggle', false);
  await setSwitch(page, 'mirrorToggle', true);
  await setSwitch(page, 'cueToggle', true);
  const center = page.locator('#alignButtons [data-align="center"]');
  await center.click();
  await byId(page, 'fontRange').fill('30');
  await byId(page, 'speedModeLabel').click();
  await byId(page, 'speedRange').press('Home');
  assert.equal(await byId(page, 'speedValue').innerText(), '0.5×');
  assert.equal(await center.getAttribute('aria-pressed'), 'true', 'center selected before starting');
  assert.equal(await byId(page, 'fontRange').inputValue(), '30', 'font slider retains its value before starting');
  assert.equal(await byId(page, 'fontValue').innerText(), '30', 'app accepted the text size before starting');
  assert.ok(await byId(page, 'mirrorToggle').isChecked(), 'app retains mirror after setting pace and size');
  assert.ok(await byId(page, 'cueToggle').isChecked(), 'cue stays selected before starting');

  await byId(page, 'startButton').click();
  await playingReader(page).waitFor();
  assert.ok(await nav.isHidden());
  assert.ok(await editor.evaluate(el => !!el.closest('[inert]')), 'editor controls are inert behind the active reader');
  await page.keyboard.press('Tab');
  assert.ok(await reader.evaluate(el => el.contains(document.activeElement)), 'Tab does not focus the background editor');
  await reader.focus();
  assert.equal(await pause.getAttribute('aria-label'), pauseName);
  assert.equal(await byId(page, 'readerContent').textContent(), script);
  const appearance = await byId(page, 'readerContent').evaluate(node => {
    const style = getComputedStyle(node);
    return { alignment: style.textAlign, size: style.fontSize, scaleX: new DOMMatrixReadOnly(style.transform).a };
  });
  assert.deepEqual(appearance, { alignment: 'center', size: '30px', scaleX: -1 });
  assert.ok(await reader.locator('.cue-line').isVisible());
  if (complete) {
    // DOM scrollTop often rounds to whole pixels; 18 pixels/s at 60Hz must
    // retain subpixel remainder between frames, or movement stalls.
    await page.waitForFunction(() => document.querySelector('#readerScroller').scrollTop >= 5, null, { timeout: 3500 });
    const measured = await byId(page, 'readerScroller').evaluate(async el => {
      const start = { y: el.scrollTop, t: performance.now() };
      await new Promise(resolve => setTimeout(resolve, 1050));
      return (el.scrollTop - start.y) * 1000 / (performance.now() - start.t);
    });
    assert.ok(measured >= 12 && measured <= 25, '0.5× sustains about 18 pixels per second; measured ' + measured.toFixed(1));
    console.log('Measured minimum speed:', measured.toFixed(1), 'CSS px/s');
  }
  await pause.click();
  await nav.waitFor();
  assert.equal(await pause.getAttribute('aria-label'), resumeName);
  assert.equal(await pause.getAttribute('title'), resumeName);
  const paused = { elapsed: await elapsed(page), top: await scrolled(page) };
  await page.waitForTimeout(1100);
  assert.deepEqual({ elapsed: await elapsed(page), top: await scrolled(page) }, paused);
  await position.fill('50');
  assert.ok(Math.abs(Number(await position.inputValue()) - 50) <= 1);
  await position.press('ArrowRight');
  assert.ok(Number(await position.inputValue()) >= 50);
  assert.equal(await byId(page, 'readerPaceLabel').innerText(), '0.5×', 'range consumes its own arrow keys');
  assert.equal(await elapsed(page), paused.elapsed, 'seeking never restarts the timer');
  await page.setViewportSize(mobile ? { width: 568, height: 320 } : { width: 1000, height: 680 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.ok(Math.abs(Number(await position.inputValue()) - 51) <= 2, 'resize retains normalized position');
  await page.setViewportSize(viewport);
  await page.screenshot({ path: path.join(folder, 'reader-paused.png') });
  await position.press('End');
  await page.locator('#finishLayer.show').waitFor();
  assert.ok(await nav.isHidden());
  assert.ok(await pause.isDisabled());
  assert.match(await byId(page, 'readerProgressBar').getAttribute('style'), /100%/);
  assert.ok(await byId(page, 'finishRestart').evaluate(el => el === document.activeElement), 'finish focuses its first control');
  for (const id of ['readerScroller', 'readerTopbar']) {
    assert.ok(await byId(page, id).evaluate(el => el.inert), 'finished reader cannot focus obscured ' + id);
  }
  await page.keyboard.press('Tab');
  assert.ok(await byId(page, 'finishExit').evaluate(el => el === document.activeElement), 'next focus is Exit, not the obscured topbar');
  await byId(page, 'finishRestart').click();
  await playingReader(page).waitFor();
  assert.equal(await elapsed(page), 0);
  for (const id of ['readerScroller', 'readerTopbar']) {
    assert.ok(!await byId(page, id).evaluate(el => el.inert), 'Restart restores ' + id);
  }

  // Check true taps in a touch context (matched coordinate clicks on desktop).
  await tap(Math.round(viewport.width / 2), Math.round(viewport.height * .46));
  await nav.waitFor();
  await tap(Math.round(viewport.width * .94), Math.round(viewport.height * .46));
  assert.equal(await byId(page, 'readerPaceLabel').innerText(), '0.6×');
  await tap(Math.round(viewport.width * .06), Math.round(viewport.height * .46));
  assert.equal(await byId(page, 'readerPaceLabel').innerText(), '0.5×');
  await reader.focus();
  await page.keyboard.press('Space');
  await playingReader(page).waitFor();
  await page.keyboard.press('Escape');
  await reader.waitFor({ state: 'hidden' });
  assert.ok(await byId(page, 'startButton').evaluate(el => el === document.activeElement));
  assert.equal(await editor.inputValue(), script);
  assert.ok(await editor.evaluate(el => !el.closest('[inert]')), 'closing reader restores editor controls');

  await byId(page, 'durationModeLabel').click();
  assert.equal(await byId(page, 'durationModeLabel').getAttribute('aria-pressed'), 'true');
  assert.equal(await byId(page, 'speedModeLabel').getAttribute('aria-pressed'), 'false');
  await byId(page, 'durationRange').press('End');
  assert.equal(await byId(page, 'durationValue').innerText(), '20:00');
  await page.locator('[data-adjust-duration="30"]').click();
  assert.equal(await byId(page, 'durationValue').innerText(), '20:00');
  if (complete) {
    // Large duration means particularly slow motion; use a long enough script
    // for multiple pixels within this bounded test. Detect stationary timer.
    await byId(page, 'startButton').click();
    await playingReader(page).waitFor();
    await page.waitForFunction(() => document.querySelector('#readerScroller').scrollTop >= 2, null, { timeout: 3500 });
    await byId(page, 'readerExit').click();
  }
  await byId(page, 'durationRange').press('Home');
  await page.locator('[data-adjust-duration="-30"]').click();
  assert.equal(await byId(page, 'durationValue').innerText(), '0:30');
  await page.locator('[data-adjust-duration="30"]').click();
  assert.equal(await byId(page, 'durationValue').innerText(), '1:00');
  await byId(page, 'startButton').click();
  await playingReader(page).waitFor();
  await pause.click();
  await nav.waitFor();
  const remaining = await byId(page, 'remainingDisplay').textContent().then(normalizeTime);
  const beforeSeek = await elapsed(page);
  await position.fill('75');
  assert.ok(Math.abs(Number(await position.inputValue()) - 75) <= 2);
  assert.equal(await elapsed(page), beforeSeek);
  assert.ok(Math.abs(await byId(page, 'remainingDisplay').textContent().then(normalizeTime) - remaining) <= 1);
  await byId(page, 'readerExit').click();
  await editor.fill(script + '\nLatest edit');
  await page.reload();
  assert.equal(await editor.inputValue(), script + '\nLatest edit', 'pagehide flushes pending text');
  assert.equal(await byId(page, 'durationValue').innerText(), '1:00');
  assert.ok(await byId(page, 'mirrorToggle').isChecked());
  assert.ok(await reader.isHidden());
  await byId(page, 'clearButton').click();
  await byId(page, 'confirmOk').click();
  await page.reload();
  assert.equal(await editor.inputValue(), '');
  assert.equal(await byId(page, 'durationValue').innerText(), '1:00', 'clearing script retains ordinary preferences');
}

async function optionalFallbacks(page, lang) {
  await page.evaluate(() => {
    Element.prototype.requestFullscreen = () => Promise.reject(new Error('test-only unavailable fullscreen'));
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: undefined });
  });
  await byId(page, 'scriptInput').fill('Local sample for optional browser feature checks.\n\n'.repeat(10));
  await setSwitch(page, 'fullscreenToggle', true);
  await setSwitch(page, 'wakeToggle', true);
  await setSwitch(page, 'countdownToggle', false);
  await byId(page, 'startButton').click();
  await playingReader(page).waitFor();
  await page.keyboard.press('f');
  await page.keyboard.press('Escape');
  await activeReader(page).waitFor({ state: 'hidden' });

  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('test-only storage unavailable', 'QuotaExceededError'); };
  });
  await byId(page, 'scriptInput').fill('Sample held only on screen.');
  await page.waitForFunction(() => /自動保存できません|Auto-save failed/.test(document.querySelector('#saveStatus').textContent));
  await page.locator('#downloadDetails > summary').click();
  const downloading = page.waitForEvent('download');
  await byId(page, 'saveTextButton').click();
  assert.equal((await fs.readFile(await (await downloading).path())).toString('utf8'), 'Sample held only on screen.');
  await byId(page, 'clearButton').click();
  await byId(page, 'confirmOk').click();
  assert.equal(await byId(page, 'scriptInput').inputValue(), '');
  await status(page, lang === 'ja' ? /保存データを更新できません/ : /saved copy could not be updated/);
}

async function profile(browser, file, lang, width, {full, complete}) {
  const mobile = width <= 520;
  const viewport = { width, height: mobile ? 568 : 900 };
  const variant = file.includes('self-extract') ? 'self-extract' : 'readable';
  const context = await browser.newContext({
    viewport, locale: lang, offline: true, isMobile: mobile, hasTouch: mobile, acceptDownloads: true, reducedMotion: 'reduce'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const requests = [], errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('request', req => { if (/^https?:/i.test(req.url())) requests.push(req.url()); });
  const folder = path.join(artifactDir, variant, lang + '-' + width);
  await fs.mkdir(folder, { recursive: true });
  try {
    await page.goto(pathToFileURL(path.resolve(file)).href);
    const editor = byId(page, 'scriptInput');
    await editor.waitFor();
    await page.waitForFunction(language => document.querySelector('#languageButton').textContent === (language === 'ja' ? 'EN' : 'JA'), lang);
    assert.equal(await page.locator('html').getAttribute('lang'), lang);
    if (await byId(page, 'startButton').isEnabled()) {
      await byId(page, 'startButton').click();
      assert.ok(await byId(page, 'toast').evaluate(el => !!el.textContent.trim()));
    }
    assert.ok(await activeReader(page).isHidden(), 'blank script never opens the reader');
    await scriptFiles(page, lang, full);
    await readerMode(page, lang, mobile, folder, complete);
    if (full) await optionalFallbacks(page, lang);
    assert.deepEqual(errors, [], 'no uncaught or console errors');
    assert.deepEqual(requests, [], 'no HTTP(S) runtime requests');
    console.log('PASS', file, lang, width + 'x' + viewport.height, 'files, save/cancel/reload, countdown, native reader/touch or click, timing/seek/resize, repeat and clear');
  } catch (error) {
    await page.screenshot({ path: path.join(folder, 'failure.png') }).catch(() => {});
    throw new Error(file + ' / ' + lang + ' / ' + width + 'px: ' + error.message, { cause: error });
  } finally {
    await context.close();
  }
}

async function main() {
  const args = process.argv.slice(2);
  const files = args.length ? args : ['dist/index.html', 'dist/index.self-extract.html'];
  const browser = await chromium.launch(process.env.POCKET_CHROMIUM ? { executablePath: process.env.POCKET_CHROMIUM } : {});
  try {
    for (const file of files) {
      const selfExtract = file.includes('self-extract');
      await profile(browser, file, selfExtract ? 'ja' : 'en', 1360, { full: true, complete: true });
      await profile(browser, file, selfExtract ? 'en' : 'ja', 320, { full: false, complete: false });
    }
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
