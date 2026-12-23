const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, file } = require('./helpers/reader-harness.cjs');

const script = '日本語 😀\n\n<script>literal text</script>\nLast paragraph';
async function reader(saved = {}) {
  const h = loadApp({ text: script, ...saved });
  await h.el('startButton').click(); h.frame();
  return h;
}
async function pause(h, elapsed = 60000) {
  h.probe.state.elapsedMs = elapsed;
  await h.el('readerPause').click();
}
async function seek(h, percent) {
  h.el('readingPosition').value = percent;
  await h.el('readingPosition').fire('input');
}
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

test('paused manual scroll recalculates target pace before displaying and resuming', async () => {
  const h = await reader({ paceMode: 'duration', duration: 180 });
  h.probe.state.elapsedMs = 60000;
  h.el('readerScroller').scrollTop = h.probe.state.endScroll / 3;
  h.probe.applyPace(); await h.el('readerPause').click();
  h.el('readerScroller').scrollTop = h.probe.state.endScroll * .75;
  await h.el('readerScroller').fire('scroll');
  near(h.probe.state.pxPerSec, h.probe.state.endScroll * .25 / 120);
  assert.equal(h.el('remainingDisplay').textContent, '2:00');
  assert.equal(h.el('elapsedDisplay').textContent, '1:00');
  assert.equal(h.el('readingPosition').value, '75');
  await h.el('readerPause').click();
  near(h.probe.state.pxPerSec, h.probe.state.endScroll * .25 / 120);
  assert.equal(h.probe.state.playing, true);
});

for (const playing of [false, true]) for (const paceMode of ['duration', 'speed']) {
  test(`resize restores the ratio before pace/display (${paceMode}, ${playing ? 'playing' : 'paused'})`, async () => {
    const h = await reader({ paceMode, duration: 180, speed: 1.2 });
    h.probe.state.elapsedMs = 60000;
    h.el('readerScroller').scrollTop = h.probe.state.endScroll * .5;
    h.probe.applyPace(); h.probe.tick(0); if (!playing) await h.el('readerPause').click();
    const oldEnd = h.probe.state.endScroll;
    h.el('readerContent').scrollHeight += oldEnd;
    h.windowEvents.resize();
    near(h.el('readerScroller').scrollTop / h.probe.state.endScroll, .5);
    assert.equal(h.el('readerProgressBar').style.width, '50%');
    assert.equal(h.el('readingPosition').value, '50');
    assert.equal(h.probe.state.elapsedMs, 60000);
    assert.equal(h.probe.state.playing, playing);
    near(h.probe.state.pxPerSec, paceMode === 'duration' ? h.probe.state.endScroll * .5 / 120 : 43.2);
    if (paceMode === 'duration') assert.equal(h.el('remainingDisplay').textContent, '2:00');
    await h.el('readerScroller').fire('scroll');
    if (paceMode === 'duration') assert.equal(h.el('remainingDisplay').textContent, '2:00');
  });
}

for (const playing of [false, true]) for (const firstEvent of ['resize', 'scroll', 'frame']) {
  test(`shrinking geometry retains pre-clamp progress (${playing ? 'playing' : 'paused'}, ${firstEvent} first)`, async () => {
    const h = await reader({ paceMode: 'duration', duration: 180 });
    h.probe.state.elapsedMs = 60000;
    h.el('readerScroller').scrollTop = h.probe.state.endScroll * .75; h.probe.tick(0);
    if (!playing) await h.el('readerPause').click();
    const scroller = h.el('readerScroller'); let position = scroller.scrollTop;
    Object.defineProperty(scroller, 'scrollTop', { get: () => Math.min(position, h.el('readerContent').scrollHeight - scroller.clientHeight), set: value => { position = Math.max(0, Math.min(value, h.el('readerContent').scrollHeight - scroller.clientHeight)); } });
    h.el('readerContent').scrollHeight = 1600;
    assert.equal(scroller.scrollTop, 800, 'browser reflow clamps the old 1200px position');
    if (firstEvent === 'scroll') await scroller.fire('scroll');
    if (firstEvent === 'frame' && playing) h.probe.tick(0);
    h.windowEvents.resize();
    near(scroller.scrollTop, 600); assert.equal(h.el('readerProgressBar').style.width, '75%');
    assert.equal(h.el('remainingDisplay').textContent, '2:00'); assert.equal(h.probe.state.elapsedMs, 60000);
    assert.equal(h.probe.state.playing, playing); near(h.probe.state.pxPerSec, 200 / 120);
  });
}

test('a new seek wins over cached progress when reflow has not delivered resize yet', async () => {
  const h = await reader({ paceMode: 'duration' }); await pause(h); await seek(h, 75);
  h.el('readerContent').scrollHeight = 1600;
  await seek(h, 25);
  assert.equal(h.el('readerScroller').scrollTop, 200);
  assert.equal(h.el('readerProgressBar').style.width, '25%');
  h.windowEvents.resize();
  assert.equal(h.el('readerScroller').scrollTop, 200);
  assert.equal(h.el('remainingDisplay').textContent, '2:00');
});

for (const action of ['pause', 'resume']) test(`${action} during reflow preserves the cached position`, async () => {
  const h = await reader({ paceMode: 'duration' }); h.probe.state.elapsedMs = 60000;
  h.el('readerScroller').scrollTop = 1200; h.probe.tick(0);
  if (action === 'resume') await h.el('readerPause').click();
  const scroller = h.el('readerScroller'); let position = scroller.scrollTop;
  Object.defineProperty(scroller, 'scrollTop', { get: () => Math.min(position, h.el('readerContent').scrollHeight - scroller.clientHeight), set: value => { position = Math.min(value, h.el('readerContent').scrollHeight - scroller.clientHeight); } });
  h.el('readerContent').scrollHeight = 1600;
  await h.el('readerPause').click(); h.windowEvents.resize();
  assert.equal(scroller.scrollTop, 600); assert.equal(h.el('readerProgressBar').style.width, '75%');
  assert.equal(h.el('remainingDisplay').textContent, '2:00'); assert.equal(h.probe.state.elapsedMs, 60000);
  assert.equal(h.probe.state.playing, action === 'resume');
});

test('position control is labeled, bilingual, native 0–100 range with visible focus', async () => {
  const h = loadApp({ text: script });
  assert.equal(h.el('readerNavigation').hidden, true);
  assert.equal(h.el('readingPosition').disabled, true);
  assert.equal(h.el('readingPosition').attrs.type, 'range');
  for (const [key, value] of [['min', '0'], ['max', '100'], ['step', '1']]) assert.equal(h.el('readingPosition').attrs[key], value);
  assert.equal(h.el('readingPositionLabel').attrs.for, 'readingPosition');
  assert.equal(h.el('readingPositionLabel').textContent, 'Reading position');
  await h.el('languageButton').click();
  assert.equal(h.el('readingPositionLabel').textContent, '読み位置');
  assert.match(h.source, /input:focus-visible/);
});

for (const paceMode of ['speed', 'duration']) test(`repeated seek clamps position, stays paused and retains elapsed time (${paceMode})`, async () => {
  const h = await reader({ paceMode, duration: 180, speed: 1.2 });
  assert.equal(h.el('readingPosition').disabled, true);
  await seek(h, 75); assert.equal(h.el('readerScroller').scrollTop, 0);
  await pause(h);
  assert.equal(h.el('readerNavigation').hidden, false);
  assert.equal(h.el('readingPosition').disabled, false);
  for (const percent of [25, 50, 75, 0, -15, 50, 25]) {
    await seek(h, percent);
    const expected = Math.max(0, percent);
    near(h.el('readerScroller').scrollTop, h.probe.state.endScroll * expected / 100);
    assert.equal(h.el('readingPositionValue').textContent, `${expected}%`);
    assert.equal(h.el('readerProgressBar').style.width, `${expected}%`);
    assert.equal(h.probe.state.playing, false);
    assert.equal(h.probe.state.elapsedMs, 60000);
    if (paceMode === 'duration') assert.equal(h.el('remainingDisplay').textContent, '2:00');
    else near(h.probe.state.pxPerSec, 43.2);
  }
  const position = h.el('readerScroller').scrollTop;
  await seek(h, 'bad'); assert.equal(h.el('readerScroller').scrollTop, position);
  await h.el('readerPause').click(); h.frame(80);
  assert.ok(h.el('readerScroller').scrollTop > position);
  assert.equal(h.probe.state.elapsedMs, 60080);
  assert.equal(h.el('readerNavigation').hidden, true);
});

for (const percent of [100, 150]) test(`seek ${percent}% uses finish and Restart resets the session`, async () => {
  const h = await reader({ paceMode: 'duration' }); await pause(h); await seek(h, percent);
  assert.equal(h.probe.state.ended, true); assert.equal(h.probe.state.playing, false);
  assert.equal(h.el('finishLayer').classList.contains('show'), true);
  assert.equal(h.el('readerProgressBar').style.width, '100%');
  assert.equal(h.el('readingPositionValue').textContent, '100%');
  assert.equal(h.el('remainingDisplay').textContent, '0:00');
  assert.equal(h.el('elapsedDisplay').textContent, '1:00');
  await h.el('readerPause').click(); assert.equal(h.probe.state.playing, false);
  await h.el('finishRestart').click();
  assert.equal(h.probe.state.ended, false); assert.equal(h.probe.state.playing, true);
  assert.equal(h.probe.state.elapsedMs, 0); assert.equal(h.el('readerScroller').scrollTop, 0);
  assert.equal(h.el('readingPosition').value, '0');
  assert.equal(h.el('finishLayer').classList.contains('show'), false);
});

test('100% finishes even when native scroll geometry clamps below the theoretical endpoint', async () => {
  const h = await reader({ paceMode: 'duration' }); await pause(h);
  const scroller = h.el('readerScroller'); let position = 0;
  const physicalEnd = h.probe.state.endScroll - .013;
  Object.defineProperty(scroller, 'scrollTop', { get: () => position, set: value => { position = Math.max(0, Math.min(value, physicalEnd)); } });
  await seek(h, 100);
  assert.equal(h.probe.state.ended, true); assert.equal(h.probe.state.playing, false);
  assert.equal(h.el('readerProgressBar').style.width, '100%');
  assert.equal(h.el('readingPositionValue').textContent, '100%');
  assert.equal(h.el('remainingDisplay').textContent, '0:00');
  h.windowEvents.resize(); await scroller.fire('scroll');
  assert.equal(h.el('readerProgressBar').style.width, '100%');
  assert.equal(h.el('remainingDisplay').textContent, '0:00');
});

test('manual scroll to a fractionally clamped physical bottom also finishes', async () => {
  const h = await reader({ paceMode: 'duration' }); await pause(h);
  const scroller = h.el('readerScroller'), physicalEnd = h.probe.state.endScroll - .013;
  scroller.scrollHeight = physicalEnd + scroller.clientHeight;
  scroller.scrollTop = physicalEnd; await scroller.fire('scroll');
  assert.equal(h.probe.state.ended, true); assert.equal(h.el('remainingDisplay').textContent, '0:00');
  assert.equal(h.el('readingPositionValue').textContent, '100%');
});

test('99% on a short script remains paused even within one pixel of the end', async () => {
  const h = await reader({ text: '短文', paceMode: 'duration' }); await pause(h);
  h.el('readerContent').scrollHeight = 880; h.el('readerScroller').scrollHeight = 880; h.windowEvents.resize();
  await seek(h, 99);
  assert.equal(h.probe.state.ended, false); assert.equal(h.probe.state.playing, false);
  assert.equal(h.el('readingPositionValue').textContent, '99%'); assert.equal(h.el('remainingDisplay').textContent, '2:00');
});

test('expired target retains the existing five-second floor after seek', async () => {
  const h = await reader({ paceMode: 'duration', duration: 60 }); await pause(h, 70000); await seek(h, 75);
  near(h.probe.state.pxPerSec, h.probe.state.endScroll * .25 / 5);
  assert.equal(h.el('remainingDisplay').textContent, '0:05'); assert.equal(h.probe.state.elapsedMs, 70000);
});

test('short script, clamped manual scroll and finished resize remain bounded', async () => {
  const h = await reader({ text: '短文😀', paceMode: 'duration' }); await pause(h, 0);
  h.el('readerContent').scrollHeight = 810; h.windowEvents.resize();
  await seek(h, 75); assert.equal(h.probe.state.ended, false);
  h.el('readerScroller').scrollTop = -30; await h.el('readerScroller').fire('scroll');
  assert.equal(h.el('readerScroller').scrollTop, 0);
  h.el('readerScroller').scrollTop = h.probe.state.endScroll + 100;
  await h.el('readerScroller').fire('scroll'); assert.equal(h.probe.state.ended, true);
  const oldEnd = h.probe.state.endScroll; h.el('readerContent').scrollHeight += oldEnd; h.windowEvents.resize();
  assert.equal(h.el('readerProgressBar').style.width, '100%'); assert.equal(h.probe.state.ended, true);
});

test('fractional-pixel distance still honors remaining target time before the endpoint', async () => {
  const h = await reader({ text: '短', paceMode: 'duration', duration: 180 }); await pause(h);
  h.el('readerContent').scrollHeight = 800.1; h.windowEvents.resize();
  assert.ok(h.probe.state.endScroll < 2);
  await seek(h, 75);
  assert.equal(h.el('remainingDisplay').textContent, '2:00');
  near(h.probe.state.pxPerSec, h.probe.state.endScroll * .25 / 120);
  assert.equal(h.probe.state.ended, false);
});

test('range keyboard input and position-area clicks never trigger reader shortcuts/tap playback', async () => {
  const h = await reader(); await pause(h);
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', ' ', 'r', 'f']) {
    assert.equal(await h.key(key, { target: h.el('readingPosition') }), false, key);
  }
  assert.equal(h.probe.state.playing, false); assert.equal(h.probe.state.elapsedMs, 60000); assert.equal(h.probe.state.speed, 1);
  for (const target of ['readingPosition', 'readingPositionLabel', 'readerNavigation']) {
    await h.el('readerView').fire('click', { target: h.el(target), clientX: 500 });
    assert.equal(h.probe.state.playing, false);
  }
  for (const target of ['scriptInput', 'fileNameInput']) assert.equal(await h.key('r', { target: h.el(target) }), false);
  assert.equal(await h.key('r', { isComposing: true }), false);
  assert.equal(await h.key('r', { ctrlKey: true }), false);
  assert.equal(h.probe.state.elapsedMs, 60000);
  assert.equal(await h.key('ArrowRight'), true); assert.equal(h.probe.state.speed, 1.1);
  assert.equal(await h.key(' '), true); assert.equal(h.probe.state.playing, true);
  assert.equal(await h.key('r'), true); assert.equal(h.probe.state.elapsedMs, 0);
});

test('keyboard Start moves focus into the reader; buttons keep native activation and other shortcuts', async () => {
  const h = loadApp({ text: script }); h.el('startButton').focus();
  await h.el('startButton').click(); h.frame();
  assert.equal(h.document.activeElement, h.el('readerView'));
  assert.equal(h.el('readerView').attrs.tabindex, '-1');
  assert.equal(await h.key(' ', { target: h.document.activeElement }), true);
  assert.equal(h.probe.state.playing, false);
  h.el('readerPause').focus();
  assert.equal(await h.key(' ', { target: h.document.activeElement }), false);
  assert.equal(await h.key('Enter', { target: h.document.activeElement }), false);
  assert.equal(await h.key('ArrowRight', { target: h.document.activeElement }), true);
  assert.equal(h.probe.state.speed, 1.1);
  assert.equal(await h.key('r', { target: h.document.activeElement }), true);
  assert.equal(h.probe.state.playing, true);
  await h.key('Escape', { target: h.document.activeElement });
  assert.equal(h.probe.state.readerOpen, false); assert.equal(h.document.activeElement, h.el('startButton'));
});

test('startup/countdown cannot seek or shortcut into playing; closed startup cannot resume a newer session', async () => {
  const h = loadApp({ text: script, countdown: true });
  const first = h.el('startButton').click(); h.frame();
  assert.equal(h.el('readingPosition').disabled, true); assert.equal(h.el('readerNavigation').hidden, true);
  await seek(h, 75); await h.el('readerPause').click(); await h.key('r'); await h.key(' ');
  assert.equal(h.el('readerScroller').scrollTop, 0); assert.equal(h.probe.state.playing, false);
  await h.el('readerExit').click();
  assert.equal(h.el('countdownLayer').classList.contains('show'), false);
  h.probe.state.countdown = false;
  await h.el('startButton').click(); h.frame(); await pause(h, 12000);
  await h.advanceTime(1000); await first;
  assert.equal(h.probe.state.playing, false); assert.equal(h.probe.state.elapsedMs, 12000);
  assert.equal(h.el('readingPosition').disabled, false);
});

test('normal countdown and delayed fullscreen keep position disabled until playback starts', async () => {
  const h = loadApp({ text: script, countdown: true, fullscreen: true });
  let resolve; h.document.documentElement.requestFullscreen = () => new Promise(r => { resolve = r; });
  const start = h.el('startButton').click();
  assert.equal(h.el('readingPosition').disabled, true); await seek(h, 50);
  assert.equal(h.probe.state.playing, false); resolve(); await Promise.resolve(); await Promise.resolve();
  for (let n = 0; n < 3; n++) await h.advanceTime(1000); await start;
  assert.equal(h.probe.state.playing, true); assert.equal(h.el('readingPosition').disabled, true);
  await pause(h, 0); assert.equal(h.el('readingPosition').disabled, false);
});

test('exit/reopen and import/Clear preserve literal text, settings, file behavior and storage shape', async () => {
  const h = await reader({ mirror: true, align: 'center', speed: 1.2 }); await pause(h); await seek(h, 50);
  assert.equal(h.el('readerContent').textContent, script);
  assert.equal(h.el('readerContent').classList.contains('mirror'), true);
  assert.equal(h.el('readerContent').classList.contains('center'), true);
  await h.el('readerExit').click(); await h.el('startButton').click(); h.frame();
  assert.equal(h.probe.state.elapsedMs, 0); assert.equal(h.el('readerScroller').scrollTop, 0);
  await h.el('readerExit').click(); await h.select(file('置換 😀', 'new.txt')); await h.el('replaceCancel').click();
  assert.equal(h.el('scriptInput').value, script);
  await h.select(file('置換 😀', 'new.txt')); await h.el('replaceOk').click();
  assert.equal(h.el('scriptInput').value, '置換 😀'); assert.equal(h.saved().speed, 1.2); assert.equal(h.saved().mirror, true);
  assert.equal(h.el('fileNameInput').value, 'new.txt');
  await h.el('clearButton').click(); await h.el('confirmCancel').click(); assert.equal(h.el('scriptInput').value, '置換 😀');
  await h.el('clearButton').click(); await h.el('confirmOk').click(); assert.equal(h.el('scriptInput').value, '');
  assert.equal(h.el('fileNameInput').value, 'pocket-teleprompter.txt');
  assert.deepEqual(Object.keys(h.saved()).sort(), ['lang','text','readerMode','paceMode','speed','duration','fontSize','align','mirror','cue','countdown','wake','fullscreen'].sort());
});

// Removing the one-second countdown interval must start playback too soon.
test('the advertised three-second countdown holds each numeral for a full second', async () => {
  const h = loadApp({ text: script, countdown: true });
  const started = h.el('startButton').click(); h.frame();
  for (const numeral of [3, 2, 1]) {
    assert.equal(String(h.el('countdownNumber').textContent), String(numeral));
    assert.equal(h.probe.state.playing, false);
    await h.advanceTime(999);
    assert.equal(String(h.el('countdownNumber').textContent), String(numeral));
    assert.equal(h.probe.state.playing, false, 'scrolling must wait for all three seconds');
    assert.equal(h.probe.state.elapsedMs, 0);
    await h.advanceTime(1);
  }
  await started;
  assert.equal(h.probe.state.playing, true);
  assert.equal(h.el('countdownLayer').classList.contains('show'), false);
  assert.equal(h.probe.state.elapsedMs, 0);
  await h.el('readerPause').click(); assert.equal(h.probe.state.playing, false);
  await h.el('readerPause').click(); assert.equal(h.probe.state.playing, true);
  h.probe.state.elapsedMs = 4500; await h.el('restartButton').click();
  assert.equal(h.probe.state.playing, true); assert.equal(h.probe.state.elapsedMs, 0);
});

for (const elapsed of [0, 999, 1999, 2999]) test(`exit at ${elapsed}ms cancels countdown and cannot resume the next session`, async () => {
  const h = loadApp({ text: script, countdown: true });
  const started = h.el('startButton').click(); h.frame(); await h.advanceTime(elapsed);
  await h.el('readerExit').click();
  assert.equal(h.probe.state.playing, false); assert.equal(h.el('countdownLayer').classList.contains('show'), false);
  h.probe.state.countdown = false; await h.el('startButton').click(); h.frame();
  await h.el('readerPause').click(); h.probe.state.elapsedMs = 5000;
  await h.advanceTime(3000); await started;
  assert.equal(h.probe.state.playing, false); assert.equal(h.probe.state.elapsedMs, 5000);
  assert.equal(h.el('readerNavigation').hidden, false);
});

for (const initial of ['en', 'ja']) test(`header labels and privacy stay localized through repeated toggles from ${initial}`, async () => {
  const h = loadApp({ text: script, lang: initial });
  for (let i = 0; i < 4; i++) {
    const ja = h.probe.state.lang === 'ja';
    const target = ja ? '英語に切り替え' : 'Switch to Japanese';
    const help = ja ? '使い方と注意事項' : 'How to use & notes';
    assert.equal(h.document.documentElement.lang, ja ? 'ja' : 'en');
    assert.equal(h.el('languageButton').textContent, ja ? 'EN' : 'JA');
    assert.equal(h.el('languageButton').attrs['aria-label'], target);
    assert.equal(h.el('languageButton').attrs.title, target);
    assert.equal(h.el('helpButton').attrs['aria-label'], help);
    assert.equal(h.el('helpButton').attrs.title, help);
    const badge = h.document.querySelectorAll('[data-i18n]').find(el => el.dataset.i18n === 'localOnly');
    assert.equal(badge.textContent, ja ? '完全ローカル処理' : 'Fully local processing');
    const version = require('../app.config.json').version;
    assert.equal(h.el('footerVersion').textContent, 'v' + version);
    assert.equal(h.el('buildVersion').textContent, version);
    await h.el('helpButton').click(); assert.equal(h.el('helpDialog').open, true); h.el('helpDialog').close();
    await h.el('languageButton').click();
    assert.equal(h.saved().text, script); assert.equal(h.saved().lang, h.probe.state.lang);
    const reloaded = loadApp(h.saved());
    assert.equal(reloaded.document.documentElement.lang, h.probe.state.lang);
    assert.equal(reloaded.el('languageButton').attrs['aria-label'], h.el('languageButton').attrs['aria-label']);
  }
});

test('Target time uses a 30-second floor in saved settings, slider and reader shortcuts', async () => {
  const h = loadApp({ text: script, paceMode: 'duration', duration: 15 });
  const slider = h.el('durationRange');
  assert.equal(slider.attrs.min, '30');
  assert.equal(slider.attrs.max, '1200');
  assert.equal(slider.attrs.step, '30');
  assert.equal(h.probe.state.duration, 30);
  assert.equal(h.el('durationValue').textContent, '0:30');
  slider.value = '30';
  await slider.fire('input');
  await slider.fire('change');
  assert.equal(h.saved().duration, 30);
  await h.el('startButton').click(); h.frame();
  assert.equal(h.el('readerPaceLabel').textContent, 'Target time 0:30');
  await h.key('ArrowRight');
  assert.equal(h.probe.state.duration, 30);
  await h.key('ArrowLeft');
  assert.equal(h.probe.state.duration, 60);
  await h.key('ArrowRight');
  assert.equal(h.probe.state.duration, 30);
  assert.equal(h.saved().duration, 30);
});

test('F shortcut tolerates unavailable, synchronous and async Fullscreen API failures', async () => {
  const h = await reader({ fullscreen: false });
  assert.equal(await h.key('f'), true, 'F should be handled even without Fullscreen API');
  assert.equal(h.probe.state.playing, true);
  h.document.documentElement.requestFullscreen = () => undefined;
  assert.equal(await h.key('f'), true, 'a fullscreen implementation returning void must be safe');
  h.document.documentElement.requestFullscreen = () => { throw new Error('blocked'); };
  assert.equal(await h.key('f'), true, 'synchronous fullscreen errors must be handled');
  h.document.documentElement.requestFullscreen = () => Promise.reject(new Error('denied'));
  assert.equal(await h.key('f'), true, 'rejected fullscreen requests must be handled');
  await Promise.resolve();
  assert.equal(h.probe.state.playing, true);
});

const retakeScript = '  😀 導入\r\n同じ段落\r\n　\t\r\n  二つ目\n本文\n\n最後  ';

async function chooseParagraph(h, index) {
  h.el('paragraphSelect').value = String(index);
  await h.el('paragraphSelect').fire('change');
}

test('paused paragraph choices preserve CRLF, ordinary line breaks, glyph offsets and elapsed time', async () => {
  const geometry = {lineHeight: 40};
  const h = loadApp({text: retakeScript, paceMode:'duration', duration:180, lang:'ja'}, false, {geometry});
  assert.equal(h.probe.state.readerMode,'scroll');
  await h.el('startButton').click(); h.frame();
  assert.equal(h.el('readerNavigation').hidden,true);
  assert.equal(h.el('readerContent').textContent,retakeScript.trim());
  assert.deepEqual(Array.from(h.probe.state.paragraphs, ({start,end})=>retakeScript.trim().slice(start,end)), ['😀 導入\r\n同じ段落','  二つ目\n本文','最後']);
  await pause(h, 51000);
  assert.equal(h.el('paragraphSeek').hidden,false);
  assert.equal(h.el('paragraphGroupWrap').hidden,true);
  assert.deepEqual(h.el('paragraphSelect').children.map(option=>option.textContent), ['段落を選ぶ','1. 😀 導入','2. 二つ目','3. 最後']);
  await chooseParagraph(h,1);
  assert.equal(h.el('paragraphSelect').value,'');
  assert.equal(h.el('readerScroller').scrollTop,120);
  assert.equal(h.probe.state.paragraphAnchor,1);
  assert.equal(h.probe.state.elapsedMs,51000);
  assert.equal(h.probe.state.playing,false);
  near(h.probe.state.pxPerSec,(h.probe.state.endScroll-120)/129);
  assert.equal(await h.key('ArrowDown',{target:h.el('paragraphSelect')}),false);
  assert.equal(await h.key('ArrowRight',{target:h.el('paragraphSelect')}),false);
  geometry.lineHeight=55; h.windowEvents.resize();
  assert.equal(h.el('readerScroller').scrollTop,165,'Retake paragraph stays anchored on reflow');
  await seek(h,20);assert.equal(h.probe.state.paragraphAnchor,null);
  await chooseParagraph(h,2);assert.equal(h.probe.state.ended,false);
  h.el('readerScroller').scrollTop-=15;await h.el('readerScroller').fire('scroll');
  assert.equal(h.probe.state.paragraphAnchor,2,'a delayed geometry scroll is not a new user intent');
  await h.el('readerScroller').fire('wheel',{deltaY:-15});
  h.el('readerScroller').scrollTop-=15;await h.el('readerScroller').fire('scroll');
  assert.equal(h.probe.state.paragraphAnchor,null,'deliberate native scroll releases the anchor');
  await chooseParagraph(h,1);await h.el('readerPause').click();
  assert.equal(h.probe.state.playing,true);assert.equal(h.probe.state.paragraphAnchor,null);
  assert.equal(h.probe.state.elapsedMs,51000);
});

test('native paragraph groups keep every section available without listing them all at once', async () => {
  const entries=Array.from({length:513},(_,i)=>`Paragraph ${i+1} ${'📢'.repeat(68)}`);
  const h = loadApp({text:entries.join('\n\n'),lang:'en'});
  await h.el('startButton').click();h.frame();await pause(h);
  assert.equal(h.probe.state.paragraphs.length,513);
  assert.equal(h.el('paragraphGroupWrap').hidden,false);
  assert.deepEqual(h.el('paragraphGroup').children.map(option=>option.textContent),['1–256','257–512','513–513']);
  assert.equal(h.el('paragraphSelect').children.length,257);
  assert.match(h.el('paragraphSelect').children[1].textContent,/^1\. Paragraph 1 .*…$/u);
  h.el('paragraphGroup').value='2';await h.el('paragraphGroup').fire('change');
  assert.equal(h.el('paragraphSelect').children.length,2);
  assert.equal(h.el('paragraphSelect').children[1].value,'512');
  assert.match(h.el('paragraphSelect').children[1].textContent,/^513\. Paragraph 513 /);
  await chooseParagraph(h,512);
  assert.equal(h.probe.state.paragraphAnchor,512);
  await h.el('readerScroller').fire('scroll');
  assert.equal(h.probe.state.ended,false,'a last paragraph beyond synthetic travel stays paused at the endpoint');
});

test('manual cards are opt-in, bounded, literal and restart without retaining a position', async () => {
  const text='Opening\nwith line\n\n<script>literal 😀</script>\n\nLast';
  const h=loadApp({text,readerMode:'not-a-mode',paceMode:'duration',duration:240,mirror:true,cue:false,lang:'en'});
  assert.equal(h.probe.state.readerMode,'scroll');
  await h.el('cardReaderMode').click();
  assert.equal(h.el('paceSettings').hidden,true);
  assert.equal(h.el('cardReaderMode').attrs['aria-pressed'],'true');
  assert.equal(h.saved().readerMode,'cards');assert.equal(h.saved().duration,240);
  await h.el('startButton').click();h.frame(10000);
  assert.equal(h.probe.state.playing,false);assert.equal(h.probe.state.elapsedMs,0);
  assert.equal(h.el('readerContent').textContent,'Opening\nwith line');
  assert.equal(h.el('readerContent').classList.contains('mirror'),true);
  assert.equal(h.el('readerView').classList.contains('hide-cue'),true);
  assert.equal(h.el('readerScroller').attrs.tabindex,'0');
  assert.equal(h.el('readerTime').hidden,true);assert.equal(h.el('readerPause').hidden,true);
  assert.equal(h.el('readerNavigation').hidden,true);assert.equal(h.el('cardNavigation').hidden,false);
  assert.equal(h.el('cardPosition').textContent,'1 / 3');assert.equal(h.el('previousCardButton').disabled,true);
  await h.key('ArrowLeft');assert.equal(h.probe.state.cardIndex,0);
  h.el('readerScroller').scrollTop=210;
  await h.key('PageDown');assert.equal(h.el('readerContent').textContent,'<script>literal 😀</script>');
  assert.equal(h.el('readerScroller').scrollTop,0);assert.equal(h.el('cardPosition').textContent,'2 / 3');
  await h.el('readerView').fire('click',{clientX:950});assert.equal(h.probe.state.cardIndex,1);assert.equal(h.probe.state.duration,240);
  assert.equal(await h.key('ArrowDown',{target:h.el('readerScroller')}),false);
  assert.equal(await h.key(' ',{target:h.el('readerScroller')}),false);
  await h.el('nextCardButton').focus();await h.el('nextCardButton').click();
  assert.equal(h.el('nextCardButton').disabled,true);assert.equal(h.document.activeElement,h.el('previousCardButton'));
  await h.key('ArrowRight');assert.equal(h.probe.state.cardIndex,2);assert.equal(h.probe.state.ended,false);
  await h.key('r');assert.equal(h.el('cardPosition').textContent,'1 / 3');
  await h.el('nextCardButton').click();await h.key('Escape');
  assert.equal(h.document.activeElement,h.el('startButton'));assert.equal(h.saved().text,text);assert.equal('cardIndex' in h.saved(),false);
  await h.el('startButton').click();assert.equal(h.el('cardPosition').textContent,'1 / 3');
  await h.el('readerExit').click();await h.el('scrollReaderMode').click();
  assert.equal(h.el('paceSettings').hidden,false);assert.equal(h.saved().duration,240);
  await h.el('startButton').click();assert.equal(h.el('readerContent').textContent,text);assert.equal(h.el('readerScroller').attrs.tabindex,undefined);
});

test('manual mode keeps the screen awake only for a foreground reader without starting playback', async () => {
  const locks=[];
  const h=loadApp({text:'One\n\nTwo',readerMode:'cards',wake:true},false,{wakeRequest:async()=>{
    const lock={released:0,addEventListener(){},async release(){this.released++}};locks.push(lock);return lock;
  }});
  await h.el('startButton').click();
  assert.equal(locks.length,1);assert.equal(h.probe.state.playing,false);
  h.document.visibilityState='hidden';h.documentEvents.visibilitychange();
  assert.equal(locks[0].released,1);assert.equal(h.el('cardPosition').textContent,'1 / 2');
  h.document.visibilityState='visible';h.documentEvents.visibilitychange();await Promise.resolve();
  assert.equal(locks.length,2);await h.el('readerExit').click();assert.equal(locks[1].released,1);
});


test('quickly opening Cards after auto-scroll cannot leak its tap or speed feedback', async () => {
  const h=await reader();
  await h.key('ArrowRight');
  assert.equal(h.el('tapHint').classList.contains('show'),true);
  assert.equal(h.el('readerFeedback').classList.contains('show'),true);
  assert.equal(h.el('cardModeHint').hidden,true);
  await h.el('readerExit').click();await h.el('cardReaderMode').click();
  assert.equal(h.el('cardModeHint').hidden,false);
  await h.el('startButton').click();
  assert.equal(h.el('tapHint').classList.contains('show'),false);
  assert.equal(h.el('readerFeedback').classList.contains('show'),false);
});

test('late wrapping rechecks the anchored line, but late geometry does not undo a real wheel scroll', async () => {
  const geometry={lineHeight:40};
  const h=loadApp({text:retakeScript},false,{geometry});
  const scroller=h.el('readerScroller');scroller.clientWidth=320;
  await h.el('startButton').click();h.frame();await pause(h);
  await chooseParagraph(h,1);assert.equal(scroller.scrollTop,120);
  scroller.clientWidth=568;h.windowEvents.resize();h.frame();
  geometry.lineHeight=55;h.frame();assert.equal(scroller.scrollTop,165,'the final settled line geometry wins');
  await scroller.fire('wheel',{deltaY:500});
  scroller.clientWidth=570;scroller.scrollTop=665;await scroller.fire('scroll');
  assert.equal(scroller.scrollTop,665,'a late geometry measurement must not roll back a genuine wheel step');
  assert.equal(h.probe.state.paragraphAnchor,null);
});
