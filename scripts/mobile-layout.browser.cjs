'use strict';
// Native Chromium checks run only in the existing unprivileged PR build job.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const PHONE_WIDTH = 520;
const HELP = "#helpButton", LANGUAGE = "#languageButton", CLOSE = "#helpClose";
const artifacts = path.resolve(process.env.POCKET_BROWSER_ARTIFACTS || 'test-results/mobile-layout');
const config = require('../app.config.json');

async function helpAbout(page, language, width, height, label, capture) {
  const help = page.locator('#helpDialog');
  const body = help.locator('.dialog-body');
  const details = body.locator(':scope > details.build-details');
  assert.ok(await details.evaluate(el => el === el.parentElement.lastElementChild && !el.open), label + ': About is the last Help item, initially closed');
  const summary = details.locator(':scope > summary');
  assert.match((await summary.innerText()).trim(), language === 'ja' ? /アプリ情報/ : /About this app/);
  await summary.scrollIntoViewIfNeeded();
  await summary.press('Enter');
  assert.ok(await help.isVisible(), label + ': Enter on a summary must not dismiss Help');
  assert.ok(await details.evaluate(el => el.open), label + ': About keyboard expands native details');
  assert.equal(await help.locator('#buildVersion').textContent(), config.version);
  const actual = await page.locator('#buildManifest').textContent().then(JSON.parse).then(m => m.generatedAt || m.generatedAtUtc);
  const stamp = help.locator('time#builtAt');
  assert.equal(await stamp.getAttribute('datetime'), actual);
  assert.equal((await stamp.textContent()).trim(), actual.slice(0, 16).replace('T', ' ') + ' UTC');
  assert.match(await details.locator(':scope > dl').innerText(), /MIT License/);
  const license = details.locator(':scope > details');
  const licenseSummary = license.locator(':scope > summary');
  await licenseSummary.scrollIntoViewIfNeeded();
  await licenseSummary.press('Space');
  assert.ok(await help.isVisible(), label + ': Space on the license summary must not dismiss Help');
  assert.ok(await license.evaluate(el => el.open));
  const licenseText = (await license.locator('pre').textContent()).trim();
  assert.equal(licenseText, fs.readFileSync(path.resolve(__dirname, '../LICENSE'), 'utf8').replace(/\r\n/g, '\n').trim());
  await body.evaluate(el => { el.scrollTop = el.scrollHeight; });
  const lastLine = await license.locator('pre').evaluate(el => {el.scrollIntoView({block:'end'});
    const node = el.lastChild, end = node.textContent.trimEnd().length;
    const range = document.createRange();
    range.setStart(node, end - 1);
    range.setEnd(node, end);
    const line = range.getBoundingClientRect(), clip = el.closest('.dialog-body').getBoundingClientRect();
    return line.top >= clip.top - 1 && line.bottom <= clip.bottom + 1;
  });
  assert.ok(lastLine, label + ': final MIT license line is reachable');
  await licenseSummary.scrollIntoViewIfNeeded();
  await licenseSummary.press('Enter');
  assert.ok(!(await license.evaluate(el => el.open)));
  await body.evaluate(el => { el.scrollTop = el.scrollHeight; });
  if (capture) await page.screenshot({ path: path.join(artifacts, language + '-' + width + '-about.png') });
  const rect = await help.boundingBox();
  const outside = [[1,1],[width-2,1],[1,height-2],[width-2,height-2]].find(([x,y]) => x < rect.x || x > rect.x + rect.width || y < rect.y || y > rect.y + rect.height);
  assert.ok(outside, label + ': outside click is possible at this viewport');
  await page.mouse.click(...outside);
  await help.waitFor({state:'hidden'});
  assert.ok(await page.locator(HELP).evaluate(el => el === document.activeElement), label + ': backdrop restores focus');
}

async function exerciseActions(page, width, label) {
  const example = await page.locator('html').getAttribute('lang') === 'ja'
    ? '本日はお越しいただき、ありがとうございます。\\n\\n最初に、今回の発表の内容を簡単にご説明します。\\n続いて、具体的な事例を紹介します。\\n\\nそれでは始めます。'
    : "Thank you for joining me today.\\n\\nI'll begin with a brief overview of the topic.\\nThen we'll look at a few examples.\\n\\nLet's get started.";
  await page.locator('#scriptInput').fill(example.replace(/\\n/g, '\n'));
  assert.equal(await page.locator('#startButton').isVisible(), true, label + ': Start remains available');
  if (width <= 820) assert.equal(await page.locator('.start-card').evaluate(el => getComputedStyle(el).position), 'fixed', label + ': fixed Start action');
}

async function main() {
  fs.mkdirSync(artifacts, {recursive:true});
  const browser = await chromium.launch(process.env.POCKET_CHROMIUM ? { executablePath: process.env.POCKET_CHROMIUM } : {});
  try {
    const cases = [];
    for (const language of ['ja', 'en']) {
      for (const [width, height] of [[1360,900], [821,700], [820,700], [PHONE_WIDTH + 1,568], [PHONE_WIDTH,568], [320,568],[360,640],[390,844], [393,252]]) cases.push({file:'dist/index.html', language, width, height});
    }
    // Also load the compressed and root download variants, without duplicating the full matrix.
    cases.push({file:'dist/index.self-extract.html', language:'en', width:360, height:640});
    cases.push({file:'pocket-teleprompter.html', language:'ja', width:1360, height:900});
    for (const {file, language, width, height} of cases) {
      const context = await browser.newContext({viewport:{width,height}, locale:language, offline:true, reducedMotion:'reduce'});
      const page = await context.newPage();
      const errors = [], requests = [];
      const label = `${file} ${language} ${width}x${height}`;
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
      page.on('request', request => { if (/^https?:/.test(request.url())) requests.push(request.url()); });
      try {
        await page.goto(pathToFileURL(path.resolve(file)).href);
        await page.locator(HELP).waitFor();
        if (await page.locator('html').getAttribute('lang') !== language) await page.locator(LANGUAGE).click();
        assert.equal(await page.locator('header .version-badge, header #versionBadge, header #footerVersion').count(), 0, label + ': version stays out of the header');
        assert.equal((await page.locator('#footerVersion').textContent()).trim(), 'v' + config.version);
        const brand = page.locator('#brandName');
        const brandMetrics = () => brand.evaluate(el => {
          const style = getComputedStyle(el);
          return {family:style.fontFamily,size:style.fontSize,clipped:el.scrollWidth > el.clientWidth + 1};
        });
        const metrics = await brandMetrics();
        assert.ok(!metrics.clipped, label + ': title fits');
        await page.locator(LANGUAGE).click();
        assert.deepEqual(await brandMetrics(), metrics, label + ': title uses the same size and font in Japanese and English');
        await page.locator(LANGUAGE).click();
        const editor = page.locator('#scriptInput');
        assert.ok(await editor.isVisible());
        assert.ok(await page.locator('#openTextButton').isVisible());
        const pickerBox = await page.locator('#openTextButton').boundingBox();
        assert.ok(pickerBox && pickerBox.x >= 0 && pickerBox.x + pickerBox.width <= width + 1, label + ': picker remains reachable');
        const intro = page.locator('.page-intro');
        assert.equal(await intro.locator('h1,h2,h3').count(), 0, label + ': no unnecessary headline');
        assert.equal(await intro.locator('p').count(), 1, label + ': single purpose sentence');
        if (width === 320) assert.ok(await intro.locator('p').evaluate(el => {
          const text = document.createRange();
          text.selectNodeContents(el);
          return text.getClientRects().length === 1;
        }), label + ': concise purpose fits on one line at 320px');
        if (width === 1360) {
          const [left,right] = await Promise.all([page.locator('.editor-card').boundingBox(), page.locator('.control-panel').boundingBox()]);
          assert.ok(left && right && Math.abs(left.y + left.height - right.y - right.height) <= 1, label + ': desktop editor and settings share their bottom edge');
        }
        assert.equal((await page.locator('[data-i18n="localOnly"]').textContent()).trim(), language === 'en' ? 'Fully local processing' : '完全ローカル処理', label + ': privacy wording');
        assert.equal(await page.locator('body > footer').isVisible(), page.viewportSize().width > 820, label + ': informational footer breakpoint');
        const badge = page.locator('.privacy-badge');
        assert.equal(await badge.isVisible(), width > 820, label + ': privacy badge visibility follows the responsive layout');
        if (width > 820) {
          const badgeBox = await badge.boundingBox();
          const labelBox = await page.locator('[data-i18n="localOnly"]').boundingBox();
          assert.ok(badgeBox && labelBox && badgeBox.x >= 0 && badgeBox.x + badgeBox.width <= width && labelBox.x >= badgeBox.x && labelBox.x + labelBox.width <= badgeBox.x + badgeBox.width + 1, label + ': visible local-processing badge fits');
        }
        await exerciseActions(page, width, label);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), label + ': page width');
        // Responsive changes must not leave the informational footer in a stale state.
        await page.setViewportSize({width:PHONE_WIDTH + 1, height});
        assert.equal(await page.locator('body > footer').isVisible(), page.viewportSize().width > 820, label + ': wider resize');
        await page.setViewportSize({width:PHONE_WIDTH, height});
        assert.equal(await page.locator('body > footer').isVisible(), false, label + ': phone resize');
        await page.setViewportSize({width,height});
        // Capture the actual viewport after resize, not a stitched full-page image of fixed controls.
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        if (width <= 820) {
          const startBox = await page.locator('#startButton').boundingBox();
          assert.ok(startBox && startBox.x >= 0 && startBox.x + startBox.width <= width && startBox.y >= 0 && startBox.y + startBox.height <= height, label + ': Start stays inside the resized viewport');
        }
        const capture = file === 'dist/index.html' && [1360,320].includes(width);
        if (capture) await page.screenshot({path:path.join(artifacts, `${language}-${width}.png`)});

        await page.locator(HELP).click();
        const body = page.locator('#helpDialog .dialog-body');
        const finalItem = body.locator('[data-i18n="helpLimit3"]');
        await finalItem.scrollIntoViewIfNeeded();
        const finalBox = await finalItem.boundingBox(), bodyBox = await body.boundingBox();
        assert.ok(finalBox && bodyBox && finalBox.y >= bodyBox.y - 1 && finalBox.y + finalBox.height <= bodyBox.y + bodyBox.height + 1, label + ': final Help guidance reachable');
        assert.ok(await body.evaluate(el => el.scrollWidth <= el.clientWidth + 1), label + ': Help width');
        const header = await page.locator('#helpDialog .dialog-head, #helpDialog .dialog-header').boundingBox();
        assert.ok(header && header.y >= 0 && header.y + header.height <= height, label + ': Help header visible');
        const beforeScroll = await page.evaluate(() => scrollY);
        await page.mouse.move(2, Math.floor(height / 2));
        await page.mouse.wheel(0,400);
        await page.waitForTimeout(100);
        assert.equal(await page.evaluate(() => scrollY), beforeScroll, label + ': modal background locked');
        await helpAbout(page, language, width, height, label, capture);
        await page.locator(HELP).press('Enter');
        await page.keyboard.press('Escape');
        assert.ok(await page.locator(HELP).evaluate(el => el === document.activeElement), label + ': Escape restores focus');
        assert.equal(await page.locator('#helpDialog').isVisible(), false, label + ': Escape closes Help');
        await page.locator(HELP).click();
        await page.locator('#helpDialog').locator(CLOSE).first().click();
        assert.equal(await page.locator('#helpDialog').isVisible(), false, label + ': Help reopens and closes');
        assert.deepEqual(errors, [], label + ': console errors');
        assert.deepEqual(requests, [], label + ': no external runtime requests');
        console.log('PASS ' + label);
      } catch (error) {
        await page.screenshot({path:path.join(artifacts,'failure.png'), fullPage:true}).catch(() => {});
        throw new Error(label + ': ' + error.message, {cause:error});
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
