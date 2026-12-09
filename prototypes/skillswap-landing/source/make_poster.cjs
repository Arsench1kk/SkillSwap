/* Render a transparent loading/no-JavaScript asset from the actual GLB scene. */
const { chromium } = require(process.env.SKILLSWAP_PLAYWRIGHT || 'playwright');
const fs = require('node:fs');
const path = require('node:path');
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await page.goto(process.env.PREVIEW_URL || 'http://127.0.0.1:4181/');
    await page.locator('.exchange-artwork').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => window.skillSwap3D?.ready && window.skillSwapKoi?.ready, null, { timeout: 60000 });
    await page.evaluate(() => {
      skillSwap3D.setPaused(true);
      Object.assign(document.querySelector('.exchange-artwork').style, { width: '1200px', maxWidth: 'none', height: '1000px' });
    });
    await page.waitForFunction(() => document.querySelector('#exchange-scene').width === 1200);
    const exchange = await page.evaluate(() => {
      skillSwap3D.renderer.shadowMap.needsUpdate = true;
      return skillSwap3D.capturePoster();
    });
    fs.writeFileSync(path.resolve(__dirname, '../assets/exchange-poster.png'), Buffer.from(exchange.split(',')[1], 'base64'));
    console.log('Rendered exchange-poster.png at 1200 × 1000.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
