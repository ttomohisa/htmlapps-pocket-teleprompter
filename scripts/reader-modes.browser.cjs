'use strict';
// Native Chromium exercises against the published-style offline HTML files.
// Synthetic scripts only; no external network or hardware permission needed.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const output = path.resolve(process.env.POCKET_BROWSER_ARTIFACTS || 'test-results/mobile-layout/reader-modes');
const get = (page, id) => page.locator('#' + id);
const reader = page => page.locator('#readerView.open');
const scroller = page => get(page, 'readerScroller');
const playing = page => page.locator('#readerView.playing');
const frame = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const timeValue = text => text.split(':').reduce((total,part) => total*60+Number(part), 0);

function fixture(lang) {
  const opening = lang === 'ja' ? '第一段落 🎙️　導入' : 'Opening 🎙️ and context';
  const lineBreak = lang === 'ja' ? 'この改行は同じ段落です。' : 'A single newline stays in this paragraph.';
  const middle = lang === 'ja' ? '第二段落・長い説明' : 'Second section: long passage';
  const tail = lang === 'ja' ? '第二段落の最後。CAFÉ / 日本語' : 'End of this long card. CAFÉ / 日本語';
  const end = lang === 'ja' ? '第三段落　まとめ' : 'Third section: closing';
  const long = Array.from({length:34}, (_,i) => lang === 'ja'
    ? `説明 ${i+1}：一つの段落の中に収まる原稿です。`
    : `Line ${i+1}: a line within the same long paragraph.`).join('\n');
  const sections = [opening + '\n' + lineBreak, middle + '\n' + long + '\n' + tail, end];
  // Include Windows newlines, blank lines containing tabs/spaces, runs of blank
  // lines, a trailing blank paragraph and Unicode without normalizing the text.
  const normalized = '\n\n' + sections[0] + '\n \t\n' + sections[1] + '\n\n\n' + sections[2] + '\n \n';
  return { sections, normalized, tail, opening, middle, end };
}

async function importScript(page, sample) {
  const waiting = page.waitForEvent('filechooser');
  await get(page,'openTextButton').click();
  await (await waiting).setFiles({
    name: 'Rehearsal text.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('\ufeff' + sample.normalized.replace(/\n/g, '\r\n'), 'utf8')
  });
  const editor = get(page,'scriptInput');
  await page.waitForFunction(value => document.querySelector('#scriptInput').value === value, sample.normalized);
  assert.equal(await editor.inputValue(), sample.normalized);
}

async function setSwitch(page,id,checked) {
  const input=get(page,id);
  if(await input.isChecked() !== checked) await page.locator('label.switch:has(#'+id+')').click();
  assert.equal(await input.isChecked(),checked,id);
}
function watchRuntime(page) {
  const collected = { requests: [], errors: [] };
  page.on('request',r => { if (/^https?:/i.test(r.url())) collected.requests.push(r.url()); });
  page.on('pageerror',e => collected.errors.push(e.message));
  page.on('console',m => { if(m.type()==='error') collected.errors.push(m.text()); });
  return collected;
}
async function viewportBounds(locator,page,description, minimum=0) {
  const box=await locator.boundingBox(), vp=page.viewportSize();
  assert.ok(box && box.width>=minimum && box.height>=minimum
    && box.x>=-1 && box.y>=-1 && box.x+box.width<=vp.width+1 && box.y+box.height<=vp.height+1,
  description+': '+JSON.stringify(box));
}
async function awayFromReader(page) {
  await get(page,'readerExit').click();
  await reader(page).waitFor({state:'hidden'});
  assert.ok(await get(page,'startButton').evaluate(el=>el===document.activeElement), 'closing Reader returns focus to Start');
}

async function realScroll(page, amount, mobile) {
  const vp=page.viewportSize();
  if (!mobile) {
    await page.mouse.move(Math.floor(vp.width/2),Math.floor(vp.height*.65));
    await page.mouse.wheel(0,amount);
    return;
  }
  // Playwright touchscreen.tap cannot move a finger. Chromium's native touch
  // dispatch enables a real scroll gesture (with move/end and no click).
  const session=await page.context().newCDPSession(page);
  try {
    const x=Math.floor(vp.width/2), y=Math.round(vp.height*.69);
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for (let step=1;step<=7;step++) {
      await session.send('Input.dispatchTouchEvent',{
        type:'touchMove', touchPoints:[{x,y:Math.round(y-Math.min(amount,vp.height*.41)*step/7)}]
      });
      await new Promise(resolve=>setTimeout(resolve,24));
    }
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  } finally {
    await session.detach();
  }
}

async function pageFor(browser, file, language, width) {
  const mobile=width<=520;
  const context=await browser.newContext({
    viewport:{width,height:mobile?568:900},locale:language,offline:true,
    isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'
  });
  const page=await context.newPage();
  page.setDefaultTimeout(9000);
  const events=watchRuntime(page);
  await page.goto(pathToFileURL(path.resolve(file)).href);
  await get(page,'scriptInput').waitFor();
  await page.waitForFunction(language=>document.documentElement.lang===language,language);
  return {context,page,events,mobile};
}

async function testFile(browser, file, language, width, checks) {
  const variant=file.includes('self-extract')?'self-extract':'readable';
  const folder=path.join(output,variant,language+'-'+width);
  await fs.mkdir(folder,{recursive:true});
  const {context,page,events,mobile}=await pageFor(browser,file,language,width);
  try {
    await checks(page,{file,language,width,mobile,folder});
    assert.deepEqual(events,{requests:[],errors:[]},'no network and no uncaught browser errors');
    console.log('PASS',file,language,width+'px','native paragraph jumps and manual cards');
  } catch(error) {
    await page.screenshot({path:path.join(folder,'failure.png')}).catch(()=>{});
    throw new Error(file+' / '+language+' / '+width+'px: '+error.message,{cause:error});
  } finally {
    await context.close();
  }
}

const mode = (page, cards) => get(page,cards?'cardReaderMode':'scrollReaderMode');
const paragraph = (page, index) => get(page,'paragraphSelect').selectOption(String(index));
const readingTime = (page,id) => get(page,id).textContent().then(timeValue);
const cardNav = page => get(page,'cardNavigation');

async function rectOfText(page,token) {
  return get(page,'readerContent').evaluate((root,text)=>{
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    let node;
    while((node=walker.nextNode())) {
      const i=node.textContent.indexOf(text);
      if(i<0) continue;
      const range=document.createRange();range.setStart(node,i);range.setEnd(node,i+text.length);
      const rect=range.getClientRects()[0];
      return {top:rect.top,bottom:rect.bottom,x:rect.x};
    }
    return null;
  },token);
}

async function retakes(page, sample, info) {
  const select=get(page,'paragraphSelect'), position=get(page,'readingPosition');
  const editor=get(page,'scriptInput');
  assert.equal(await mode(page,false).getAttribute('aria-pressed'),'true','new session defaults to continuous scroll');
  await setSwitch(page,'fullscreenToggle',false);
  await setSwitch(page,'wakeToggle',false);
  await setSwitch(page,'countdownToggle',false);
  await setSwitch(page,'cueToggle',true);
  await importScript(page,sample);
  await get(page,'durationModeLabel').click();
  await get(page,'durationRange').fill('60');
  assert.equal(await get(page,'durationValue').innerText(),'1:00');
  await get(page,'startButton').click();
  await playing(page).waitFor();
  assert.ok(await select.isHidden(),'paragraph picker hidden during playback');
  await page.waitForFunction(()=>document.querySelector('#elapsedDisplay').textContent!=='0:00');
  await get(page,'readerPause').click();
  await select.waitFor();
  assert.ok(await position.isVisible(),'percentage seek remains available');
  const options=await select.locator('option').allTextContents();
  assert.equal(options.length,4,'three nonempty blank-line-separated paragraphs plus prompt');
  assert.ok(options[1].includes(sample.opening) && options[2].includes(sample.middle) && options[3].includes(sample.end));
  assert.ok(!options[1].includes(sample.sections[0].split('\n')[1]),'show first line, not whole paragraph');
  await viewportBounds(select,page,'paragraph selector');
  assert.equal(await page.getByRole('combobox',{name:info.language==='ja'?/段落/:/paragraph/i}).and(select).count(),1,
    'paragraph picker has a localized accessible name');
  const before={elapsed:await readingTime(page,'elapsedDisplay'),remaining:await readingTime(page,'remainingDisplay')};
  const pace=await get(page,'readerPaceLabel').innerText();
  await select.focus();
  await select.press('ArrowRight');
  assert.equal(await get(page,'readerPaceLabel').innerText(),pace,'native select keys do not alter reader pace');
  assert.ok(await select.evaluate(el=>document.activeElement===el),'native select keeps keyboard focus');
  assert.ok(await playing(page).isHidden(),'native select keys never restart playback');

  const alignment=async heading=>{
    const line=await rectOfText(page,heading);
    const cue=await reader(page).locator('.cue-line').boundingBox();
    assert.ok(line && cue && line.top>=0 && line.bottom<=page.viewportSize().height,
      'jump makes the first line visibly readable: '+JSON.stringify({heading,line,cue}));
    return line.top-cue.y;
  };
  await paragraph(page,0);
  await frame(page);
  const reference=await alignment(sample.opening);
  for (const [index,heading] of [[1,sample.middle],[2,sample.end],[0,sample.opening],[1,sample.middle],[1,sample.middle]]) {
    await paragraph(page,index);
    await frame(page);
    assert.equal(await select.inputValue(),'','jump pick resets so the same retake can be repeated');
    assert.equal(await readingTime(page,'elapsedDisplay'),before.elapsed,'jump preserves elapsed time');
    assert.ok(Math.abs(await readingTime(page,'remainingDisplay')-before.remaining)<=1,'jump recalculates distance for the same remaining time');
    assert.ok(await playing(page).isHidden(),'jump remains paused');
    const offset=await alignment(heading);
    assert.ok(Math.abs(offset-reference)<=3,'jump aligns the first line to the same eye-line: '+JSON.stringify({index,offset,reference}));
  }
  const vp=page.viewportSize();
  await page.setViewportSize(info.mobile?{width:568,height:320}:{width:1000,height:680});
  await frame(page);
  assert.ok(Math.abs(await alignment(sample.middle)-reference)<=5,'resize preserves the selected paragraph line');
  await page.setViewportSize(vp);
  await frame(page);
  if (info.mobile || info.language==='en') await page.screenshot({path:path.join(info.folder,'retake-paused.png')});
  if(!info.mobile) {
    // Exit the focused native picker before scrolling Reader content. The
    // platform select may otherwise intercept a wheel even outside its box.
    await reader(page).focus();
    const scrolled=await scroller(page).evaluate(el=>el.scrollTop);
    await realScroll(page,550,false);
    await page.waitForFunction(before=>document.querySelector('#readerScroller').scrollTop>before+30,scrolled);
    await frame(page);
    const manual=Number(await position.inputValue());
    await page.setViewportSize({width:1000,height:680});
    await frame(page);
    assert.ok(Math.abs(Number(await position.inputValue())-manual)<=2,'deliberate wheel scroll replaces the paragraph snap for future reflow');
    await page.setViewportSize(vp);
    await frame(page);
    assert.equal(await readingTime(page,'elapsedDisplay'),before.elapsed);
  }
  await position.fill('25');
  assert.ok(Math.abs(Number(await position.inputValue())-25)<=2);
  await get(page,'readerPause').click();
  await playing(page).waitFor();
  assert.ok(await select.isHidden());
  await awayFromReader(page);
  assert.equal(await editor.inputValue(),sample.normalized,'retakes do not modify source text');
}

async function assertCard(page,index,sections) {
  const marker=get(page,'cardPosition');
  await marker.waitFor();
  assert.equal((await marker.textContent()).replace(/\s/g,''),index+'/'+sections.length);
  const announcement=get(page,'readerLive');
  assert.equal(await announcement.getAttribute('aria-live'),'polite');
  const announced=(await announcement.textContent()).match(/\d+/g)||[];
  assert.deepEqual(announced.sort(),[String(index),String(sections.length)].sort(),'reader announces card position and total');
  assert.equal((await get(page,'readerContent').textContent()).trim(),sections[index-1],'only current paragraph is rendered');
  assert.equal(await get(page,'previousCardButton').isDisabled(),index===1,'previous clamps at first card');
  assert.equal(await get(page,'nextCardButton').isDisabled(),index===sections.length,'next clamps at last card');
}

async function cards(page,sample,info) {
  const editor=get(page,'scriptInput');
  const previous=get(page,'previousCardButton'), next=get(page,'nextCardButton');
  const view=reader(page);
  await mode(page,true).click();
  assert.equal(await mode(page,true).getAttribute('aria-pressed'),'true');
  assert.ok(await get(page,'paceSettings').isHidden(),'manual mode does not suggest auto-scroll pacing');
  await setSwitch(page,'mirrorToggle',true);
  await setSwitch(page,'countdownToggle',true);
  await get(page,'fontRange').fill('46');
  await get(page,'startButton').click();
  await page.locator('#countdownLayer.show').waitFor();
  assert.ok(await cardNav(page).isHidden(),'manual cards are not actionable mid-countdown');
  await awayFromReader(page);
  await setSwitch(page,'countdownToggle',false);
  await get(page,'startButton').click();
  await assertCard(page,1,sample.sections);
  assert.ok(await view.locator('.cue-line').isVisible());
  assert.equal(await get(page,'readerContent').evaluate(el=>new DOMMatrixReadOnly(getComputedStyle(el).transform).a),-1,'mirror applies to card text');
  assert.equal(await get(page,'readerContent').evaluate(el=>getComputedStyle(el).fontSize),'46px');
  assert.ok(await get(page,'readerPause').isHidden(),'manual cards have no playback control');
  assert.ok(await get(page,'elapsedDisplay').isHidden(),'manual cards have no playback timer');
  const hiddenTimer=await get(page,'elapsedDisplay').textContent();
  assert.ok(await get(page,'readerNavigation').isHidden(),'manual cards have no percent/paragraph seek controls');
  await viewportBounds(next,page,'next card',info.mobile?44:0);
  await viewportBounds(previous,page,'previous card',info.mobile?44:0);
  assert.match(await previous.getAttribute('aria-label') || await previous.innerText(),info.language==='ja'?/前/:/prev/i);
  assert.match(await next.getAttribute('aria-label') || await next.innerText(),info.language==='ja'?/次/:/next/i);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'reader does not introduce horizontal page scroll');

  await view.focus();
  await page.keyboard.press('ArrowLeft');
  await assertCard(page,1,sample.sections);
  if(info.mobile) await next.tap(); else await next.click();
  await assertCard(page,2,sample.sections);
  assert.ok(await scroller(page).evaluate(el=>el.scrollTop<=1),'next card starts at top');

  await realScroll(page,260,info.mobile);
  await page.waitForFunction(()=>document.querySelector('#readerScroller').scrollTop>20);
  await assertCard(page,2,sample.sections);
  await scroller(page).evaluate(el=>el.scrollTo({top:el.scrollHeight,behavior:'instant'}));
  await frame(page);
  const tail=await rectOfText(page,sample.tail);
  const navBox=await cardNav(page).boundingBox();
  assert.ok(tail && tail.top>=0 && tail.bottom<=page.viewportSize().height && navBox &&
    (tail.bottom<=navBox.y+1 || tail.top>=navBox.y+navBox.height-1),
  'last line of a long card can be read without the controls covering it: '+JSON.stringify({tail,navBox}));
  const vp=page.viewportSize();
  await page.setViewportSize(info.mobile?{width:568,height:320}:{width:1000,height:680});
  await frame(page);
  await assertCard(page,2,sample.sections);
  await page.setViewportSize(vp);
  await frame(page);
  await assertCard(page,2,sample.sections);
  await page.screenshot({path:path.join(info.folder,'manual-card.png')});

  await view.focus();
  await page.keyboard.press('PageDown');
  await assertCard(page,3,sample.sections);
  assert.ok(await scroller(page).evaluate(el=>el.scrollTop<=1));
  await page.keyboard.press('ArrowRight');
  await assertCard(page,3,sample.sections);
  assert.ok(await page.locator('#finishLayer').isHidden(),'last card is not a timed finish');
  await page.keyboard.press('PageUp');
  await assertCard(page,2,sample.sections);
  assert.ok(await scroller(page).evaluate(el=>el.scrollTop<=1),'returning to a card starts at its beginning');
  await previous.click();
  await assertCard(page,1,sample.sections);
  await next.press('Enter');
  await assertCard(page,2,sample.sections);
  await next.press('Enter');
  await assertCard(page,3,sample.sections);
  assert.ok(await previous.evaluate(el=>el===document.activeElement),'at the last card focus moves from disabled Next to Previous');
  await reader(page).focus();
  await page.keyboard.press('r');
  await assertCard(page,1,sample.sections);
  await next.press('Enter');
  await assertCard(page,2,sample.sections);
  await page.waitForTimeout(1250);
  await assertCard(page,2,sample.sections);
  assert.ok(await playing(page).isHidden(),'no automatic playback');
  assert.equal(await get(page,'elapsedDisplay').textContent(),hiddenTimer,'manual cards never tick a playback timer');
  await page.reload();
  assert.equal(await editor.inputValue(),sample.normalized);
  assert.equal(await mode(page,true).getAttribute('aria-pressed'),'true','manual mode survives reload');
  assert.ok(await get(page,'mirrorToggle').isChecked());
  await get(page,'startButton').click();
  await assertCard(page,1,sample.sections);
  await awayFromReader(page);
  await mode(page,false).click();
  assert.equal(await get(page,'durationValue').innerText(),'1:00','manual mode preserves continuous pace settings');
}

async function fallbackAndEmptyCases(page) {
  const editor=get(page,'scriptInput');
  await mode(page,true).click();
  await editor.fill('\n \t\n ');
  if (await get(page,'startButton').isEnabled()) await get(page,'startButton').click();
  assert.ok(await reader(page).isHidden(),'blank text cannot create an empty card session');

  await setSwitch(page,'fullscreenToggle',true);
  await setSwitch(page,'wakeToggle',true);
  await setSwitch(page,'countdownToggle',false);
  await page.evaluate(()=>{
    window.readerFakeOptional={fullscreen:0,request:0,release:0};
    Element.prototype.requestFullscreen=()=>{
      window.readerFakeOptional.fullscreen++;
      return Promise.reject(new DOMException('Test-only fullscreen refusal','NotAllowedError'));
    };
    Object.defineProperty(navigator,'wakeLock',{configurable:true,value:{
      async request() {
        window.readerFakeOptional.request++;
        const sentinel=new EventTarget();
        sentinel.release=async()=>{
          window.readerFakeOptional.release++;
          sentinel.dispatchEvent(new Event('release'));
        };
        return sentinel;
      }
    }});
  });
  const single='One line 🌿\nSecond line, same paragraph.';
  await editor.fill(single);
  await get(page,'startButton').click();
  await assertCard(page,1,[single]);
  await page.waitForFunction(()=>window.readerFakeOptional.request===1);
  assert.equal(await page.evaluate(()=>window.readerFakeOptional.fullscreen),1);
  await reader(page).focus();
  await page.keyboard.press('PageDown');
  await assertCard(page,1,[single]);
  await awayFromReader(page);
  await page.waitForFunction(()=>window.readerFakeOptional.release===1);

  // Wait for the real pending edit to flush before replacing only the stored
  // mode. Otherwise pagehide correctly flushes the active editor over a
  // synthetic fixture as we navigate, hiding the migration case.
  await page.waitForFunction(text=>JSON.parse(localStorage.getItem('pocket-teleprompter:v1')).text===text,single);
  for(const value of [null,'unrecognized-mode']) {
    await page.evaluate(value=>{
      const key='pocket-teleprompter:v1';
      const record=JSON.parse(localStorage.getItem(key));
      if(value===null) delete record.readerMode; else record.readerMode=value;
      localStorage.setItem(key,JSON.stringify(record));
    },value);
    await page.reload();
    await page.waitForFunction(text=>document.querySelector('#scriptInput')?.value===text,single);
    assert.equal(await mode(page,false).getAttribute('aria-pressed'),'true','old/unknown mode falls back to continuous: '+String(value));
  }
  await setSwitch(page,'fullscreenToggle',false);
  await setSwitch(page,'wakeToggle',false);
  await get(page,'startButton').click();
  await playing(page).waitFor();
  await get(page,'readerPause').click();
  await get(page,'readingPosition').waitFor();
  assert.ok(await get(page,'paragraphSelect').isHidden(),'one paragraph needs no retake picker');
  await awayFromReader(page);
}

async function limitFile(page) {
  await get(page,'clearButton').click();
  await get(page,'confirmOk').click();
  const lines=Array.from({length:4096},(_,i)=>(String(i+1).padStart(4,'0')+' paragraph ').padEnd(254,'x'));
  lines[lines.length-1]+='zz';
  const bytes=Buffer.from(lines.join('\n\n'),'utf8');
  assert.equal(bytes.length,1048576,'fixture is exactly the accepted 1 MiB limit');
  await get(page,'textFileInput').setInputFiles({name:'many-paragraphs.txt',mimeType:'text/plain',buffer:bytes});
  await page.waitForFunction(length=>document.querySelector('#scriptInput').value.length===length,bytes.length);
  const started=performance.now();
  page.setDefaultTimeout(18000); // Bounded, with headroom for 1 MiB layout on shared CI runners.
  await get(page,'startButton').click();
  await playing(page).waitFor();
  await get(page,'readerPause').click();
  const groups=get(page,'paragraphGroup'), picker=get(page,'paragraphSelect');
  await groups.waitFor();
  const groupOptions=groups.locator('option');
  assert.equal(await groupOptions.count(),16,'4,096 paragraphs comprise 16 groups of 256');
  assert.match(await groupOptions.first().innerText(),/1.*256/);
  assert.match((await groupOptions.last().innerText()).replace(/[,，]/g,''),/3841.*4096/);
  assert.equal(await picker.locator('option').count(),257,'picker only mounts the current group plus prompt');
  await groups.selectOption(await groupOptions.last().getAttribute('value'));
  const last=picker.locator('option').last();
  assert.match((await last.innerText()).replace(/[,，]/g,''),/4096.*4096 paragraph/);
  await picker.selectOption(await last.getAttribute('value'));
  await frame(page);
  const line=await rectOfText(page,'4096 paragraph');
  assert.ok(line && line.top>=0 && line.bottom<=page.viewportSize().height,'last paragraph is reachable in the 1 MiB file');
  console.log('Accepted the full 1 MiB and jumped to paragraph 4096 in',Math.round(performance.now()-started),'ms');
  await awayFromReader(page);
}

async function runProfile(page, info) {
  const content=fixture(info.language);
  await retakes(page,content,info);
  await cards(page,content,info);
  if(info.width===1360) await fallbackAndEmptyCases(page);
  if(info.width===1360 && info.language==='en') await limitFile(page);
}
async function main() {
  const files=process.argv.slice(2);
  if(!files.length) files.push('dist/index.html','dist/index.self-extract.html');
  const browser=await chromium.launch(process.env.POCKET_CHROMIUM?{executablePath:process.env.POCKET_CHROMIUM}:{});
  try {
    for(const file of files) {
      const selfExtract=file.includes('self-extract');
      await testFile(browser,file,selfExtract?'ja':'en',1360,runProfile);
      await testFile(browser,file,selfExtract?'en':'ja',320,runProfile);
    }
  } finally {
    await browser.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
