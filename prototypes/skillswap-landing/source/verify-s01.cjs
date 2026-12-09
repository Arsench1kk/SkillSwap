/* Chromium smoke for the isolated S01 landing. No service credentials required. */
const { chromium } = require(process.env.SKILLSWAP_PLAYWRIGHT || 'playwright');
const { mkdir, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const assert = require('node:assert/strict');

const output = process.env.QA_DIR || join(tmpdir(), 'skillswap-s01-qa');
const url = process.env.PREVIEW_URL || 'http://127.0.0.1:4181/';
const log = [];
const widths = process.env.QA_WIDTHS ? process.env.QA_WIDTHS.split(',').map(Number) : [1440, 768, 390, 360];

async function fontsAndImages(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    for (const img of document.images) img.loading = 'eager';
    await Promise.all([...document.images].map(img => img.decode()));
  });
}
const viewportFits = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const screenshot = (page, filename, fullPage = false) => page.screenshot({
  path: join(output, filename), fullPage, timeout: 30000,
});
async function phase(page, value) {
  await page.evaluate(progress => {
    const chapter = document.querySelector('.exchange-scroll');
    const rect = chapter.getBoundingClientRect();
    scrollTo({ top: scrollY + rect.top + (rect.height - innerHeight) * progress, behavior: 'instant' });
  }, value);
  await page.waitForFunction(progress => Math.abs(window.skillSwap3D.progress - progress) < .02, value);
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
}
async function coinPhase(page, phase) {
  await page.evaluate(index => {
    const figure = document.querySelector('.coin-figure');
    const beat = document.querySelectorAll('[data-coin-beat]')[index - 1];
    const bounds = beat.getBoundingClientRect();
    const trigger = matchMedia('(max-width: 719px)').matches
      ? Math.min(innerHeight * .65, figure.offsetHeight + 80) : innerHeight * .55;
    scrollTo({ top: scrollY + bounds.top + bounds.height * .5 - trigger + (index === 4 ? 3 : 0), behavior: 'instant' });
  }, phase);
  await page.waitForFunction(index => {
    const progress = document.querySelector('#coin-chapter').dataset.coinProgress;
    return Math.abs(Number(progress) - index) < .025;
  }, phase);
  return page.locator('[data-coin-owner]').evaluateAll(elements => elements.map(el => ({
    x: parseFloat(el.style.getPropertyValue('--coin-x')),
    turn: parseFloat(el.style.getPropertyValue('--coin-turn')),
  })));
}
function frameSample(page) {
  return page.evaluate(() => new Promise(resolve => {
    const frames = [];
    let last;
    const sample = now => {
      if (last !== undefined) frames.push(now - last);
      last = now;
      if (frames.length < 24) requestAnimationFrame(sample);
      else {
        frames.sort((a,b) => a-b);
        resolve({ medianMs: +frames[12].toFixed(1), p95Ms: +frames[22].toFixed(1), sample: 24 });
      }
    };
    requestAnimationFrame(sample);
  }));
}
async function checkFallback(page, label) {
  await fontsAndImages(page);
  const bounds = await page.evaluate(() => {
    const steps = document.querySelector('.steps').getBoundingClientRect();
    const stage = document.querySelector('.chapter-stage').getBoundingClientRect();
    const art = document.querySelector('.exchange-artwork').getBoundingClientRect();
    const caption = document.querySelector('.match-caption').getBoundingClientRect();
    return { gap: steps.top - Math.max(stage.bottom, art.bottom, caption.bottom), sticky: getComputedStyle(document.querySelector('.chapter-stage')).position === 'sticky' };
  });
  assert.ok(bounds.gap >= -1 && !bounds.sticky, label + ' must have a static, non-overlapping stage');
  assert.ok(await viewportFits(page), label + ' overflow');
  assert.ok(await page.getByRole('heading', { name: 'Teach what you know. Learn what you need.' }).count());
  assert.equal(await page.getByRole('link', {name:'See an example'}).getAttribute('href'), '#exchange');
  log.push({ label, ...bounds });
}
(async () => {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const width of widths) {
      const height = width >= 768 ? 900 : 800;
      const page = await browser.newPage({ viewport: { width, height } });
      const errors = [];
      const models = [];
      const external = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', request => {
        const target = new URL(request.url());
        if (/^https?:$/.test(target.protocol) && target.origin !== new URL(url).origin) external.push(request.url());
        if (target.pathname.endsWith('/exchange.glb')) models.push(request.url());
      });
      await page.goto(url);
      await fontsAndImages(page);
      await page.waitForFunction(() => window.skillSwapKoi?.ready);
      const hero = await page.locator('.hero .primary').boundingBox();
      assert.ok(hero && hero.y + hero.height <= height, width + ' CTA in first view');
      assert.ok(await viewportFits(page), width + ' horizontal overflow');
      assert.equal(models.length, 0, width + ' GLB requested on initial hero');
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.className), 'skip-link');
      await page.evaluate(() => document.activeElement.blur());
      if (width === 1440 || width === 390) await screenshot(page, width + '-hero.png');
      const frames = width === 1440 || width === 390 ? await frameSample(page) : undefined;
      await page.locator('.hero .primary').click();
      assert.equal(new URL(page.url()).hash, '#exchange');
      await page.waitForFunction(() => window.skillSwap3D?.ready, null, { timeout: 45000 });
      const poses = [];
      for (const progress of [0, .25, .5, 1, 0]) {
        await phase(page, progress);
        poses.push(await page.evaluate(() => {
          const s = skillSwap3D;
          const roots = s.clusters;
          return { progress: s.progress, x: roots.map(root => root.position.x), turn: roots[0].rotation.y, arrows: s.arrowPivot.rotation.z };
        }));
        if ((width === 1440 && poses.length < 5) || (width === 390 && progress === 0 && poses.length === 1)) await screenshot(page, width + '-exchange-' + Math.round(progress * 100) + '.png');
      }
      assert.ok(poses[0].x[0] < poses[0].x[1] && poses[3].x[0] > poses[3].x[1], 'Cards swap sides');
      assert.ok(Math.abs(poses[2].turn - Math.PI) < .15 && Math.abs(poses[3].arrows - Math.PI) < .08, 'Rotation retained');
      assert.ok(Math.abs(poses[4].arrows) < .08, 'Reverse scroll returns arrows');
      assert.equal(models.length, 1);
      const paused = await page.evaluate(() => {
        document.querySelector('#scene-motion-toggle').click();
        return skillSwap3D.progress;
      });
      await page.evaluate(() => window.scrollBy({ top: 200, behavior: 'instant' }));
      await page.waitForTimeout(200);
      assert.equal(await page.evaluate(() => skillSwap3D.progress), paused);
      await page.evaluate(() => document.querySelector('#scene-motion-toggle').click());
      const stagedCoin = [];
      for (const stage of [1, 2, 3, 4, 1]) {
        stagedCoin.push(await coinPhase(page, stage));
        assert.equal(await page.locator('.coin-reward:visible').count(), stage === 4 ? 2 : 0);
        const ledgerState = stage === 1 ? 'reserved' : stage === 2 ? 'lessons' : 'returned';
        assert.equal(await page.locator('.balance-lanes').getAttribute('data-display-state'), ledgerState);
        assert.equal(await page.locator('.reward-line:visible').count(), stage === 4 ? 2 : 0);
        if ((width === 1440 || width === 390) && stagedCoin.length <= 4) {
          await screenshot(page, width + '-coin-orbit-' + stage + '.png');
        }
      }
      assert.ok(Math.abs(stagedCoin[1][0].turn) > 177 && Math.abs(stagedCoin[0][0].turn) < 4, 'The two lessons show the reverse');
      assert.ok(stagedCoin[2][0].x < stagedCoin[0][0].x && stagedCoin[2][1].x > stagedCoin[0][1].x, 'Each guarantee returns to its own side');
      assert.ok(Math.abs(stagedCoin[4][0].x - stagedCoin[0][0].x) < 1, 'Reverse scroll resumes the reserved pose');
      const coinMotion = page.getByRole('button', {name: 'Pause coin animation'});
      await coinMotion.focus();
      await page.keyboard.press('Space');
      await page.evaluate(() => scrollBy({ top: 180, behavior: 'instant' }));
      await page.waitForTimeout(100);
      assert.equal(await page.getByRole('button', {name: 'Play coin animation'}).getAttribute('aria-pressed'), 'true');
      assert.ok(Math.abs(Number(await page.locator('#coin-chapter').getAttribute('data-coin-progress')) - 1) < .025, 'Coin pose remains paused');
      await page.keyboard.press('Space');
      for (const [state, available, reserved] of [['reserved','200 SC','100 SC'],['lessons','200 SC','100 SC'],['returned','300 SC','0 SC']]) {
        await page.locator('[data-coin-state="' + state + '"]').click();
        assert.equal(await page.locator('[data-coin-state="' + state + '"]').getAttribute('aria-pressed'), 'true');
        assert.deepEqual((await page.locator('[data-available]').allTextContents()).map(s => s.trim()), [available, available]);
        assert.deepEqual((await page.locator('[data-reserved]').allTextContents()).map(s => s.trim()), [reserved, reserved]);
        if (state === 'returned') assert.equal(await page.locator('.reward-line:visible').count(), 2);
        if ((width === 1440 || width === 390) && state !== 'lessons') {
          await page.locator('.coin-story').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
          await screenshot(page, width + '-coins-' + state + '.png');
        }
      }
      assert.deepEqual(errors, []);
      assert.deepEqual(external, []);
      log.push({ width, height, poses, frames, lazyModel: true, localOnly: true, testedCoinStates: 3, stagedCoin });
      console.log('PASS interactive', width, JSON.stringify(frames || {}));
      await page.close();
    }
    for (const [label, width, options] of [['no-js-desktop',1440,{javaScriptEnabled:false}],['no-js-mobile',360,{javaScriptEnabled:false}],['reduced-motion',390,{reducedMotion:'reduce'}],['no-webgl',390,{}],['model-failure',390,{}]]) {
      const page = await browser.newPage({ ...options, viewport: { width, height: width >= 768 ? 900 : 800 } });
      if (label === 'no-webgl') await page.addInitScript(() => {
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(type,...args) {
          return /webgl/i.test(type) ? null : getContext.call(this,type,...args);
        };
      });
      if (label === 'model-failure') await page.route('**/models/exchange.glb', route => route.abort());
      await page.goto(url);
      await fontsAndImages(page);
      if (label.startsWith('no-js') || label === 'reduced-motion') {
        assert.equal(await page.locator('.coin-figure').evaluate(figure => getComputedStyle(figure).position), 'relative');
        assert.equal(await page.locator('.coin-motion').isVisible(), false);
        assert.equal(await page.locator('.coin-beats li:visible').count(), 4);
      }
      if (label === 'no-webgl') {
        await coinPhase(page, 4);
        assert.equal(await page.locator('.coin-reward:visible').count(), 2, 'Coins work without WebGL');
      }
      if (label === 'reduced-motion') {
        await page.locator('.exchange-artwork').scrollIntoViewIfNeeded();
        await page.waitForFunction(() => window.skillSwap3D?.ready);
        assert.ok(await page.evaluate(() => skillSwap3D.paused && skillSwap3D.progress === 0));
      }
      if (label === 'no-webgl' || label === 'model-failure') {
        await page.locator('.exchange-artwork').evaluate(art => art.scrollIntoView({ block: 'center', behavior: 'instant' }));
        try {
          await page.waitForFunction(() => window.skillSwap3D?.error, null, { timeout: 8000 });
        } catch (error) {
          console.error(label, await page.evaluate(() => ({
            state: document.querySelector('.exchange-artwork').dataset.state,
            ready: window.skillSwap3D?.ready, loading: window.skillSwap3D?.loading,
            webgl: !!document.createElement('canvas').getContext('webgl2'),
          })));
          throw error;
        }
      }
      await checkFallback(page,label);
      if (label.startsWith('no-js')) await screenshot(page,label+'.png', true);
      console.log('PASS fallback', label);
      await page.close();
    }
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.goto(new URL('brand-board.html',url).href);
      await fontsAndImages(page);
      assert.ok(await viewportFits(page), 'Brand board overflow');
      await screenshot(page,width+'-brand-board.png',true);
      await page.close();
    }
    await writeFile(join(output,'verification.json'),JSON.stringify(log,null,2)+'\n');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
