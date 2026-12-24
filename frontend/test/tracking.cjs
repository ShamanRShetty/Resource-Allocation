// Run with the frontend dev server running. Use the same Chromium setup as test:browser.
const { chromium } = require(require.resolve('playwright-core', { paths: [__dirname + '/../../backend'] }));
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--enable-unsafe-swiftshader']
  });
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
    page.setDefaultTimeout(6000);
    const id = 'TRK' + 'a'.repeat(32);
    const url = (process.env.FRONTEND_URL || 'http://localhost:5173') + '/track/' + id;
    let status = 503;
    let tracking = { trackingId: id, status: 'IN_TRANSIT' };
    await page.route('**/api/tracking/*', route => route.fulfill({ status, json: { tracking } }));
    await page.route('https://demotiles.maplibre.org/**', route => route.abort());
    await page.goto(url);
    await page.locator('h2').first().waitFor();
    assert.match(await page.innerText('body'), /temporarily unavailable/i);
    status = 404;
    await page.getByRole('button', { name: 'Retry' }).click();
    await page.getByText('Tracking not found', { exact: true }).waitFor();
    await page.getByRole('link', { name: 'Try another ID' }).click();
    status = 200;
    await page.getByPlaceholder('Tracking ID').fill(' ' + id + ' ');
    await page.getByRole('button', { name: 'Track delivery' }).click();
    await page.getByText('Delivery Timeline').waitFor();
    assert.doesNotMatch(await page.innerText('body'), /Cancelled|0 km/);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    status = 503;
    await page.getByText(/Updates paused/).waitFor({ timeout: 20000 });
    assert.match(await page.innerText("body"), /In Transit/);
    status = 200;
    for (const state of ['CANCELLED', 'FAILED']) {
      tracking.status = state;
      await page.reload();
      await page.getByText('Delivery Timeline').waitFor();
      assert.doesNotMatch(await page.innerText('body'), /Estimated Arrival|Delivered|Out for Delivery/);
      assert.equal(await page.getByText(new RegExp('^' + state + '$', 'i')).count(), 2);
    }
  } finally {
    await browser.close();
  }
})();
