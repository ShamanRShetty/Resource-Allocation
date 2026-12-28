const { chromium } = require('playwright-core');
const mongoose = require('mongoose');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const dbName = 'relief_test_' + randomUUID().replaceAll('-', '');
process.env.JWT_SECRET = randomUUID();
process.env.LOCAL_DEMO = 'true';
const start = require('../demo');
(async () => {
  let browser, server;
  try {
    if (process.argv.includes('--local')) {
      const { createServer } = await import('../../frontend/node_modules/vite/dist/node/index.js');
      server = await createServer({ configFile: 'vite.local.mjs' });
      await server.listen();
      const denied = await fetch('http://127.0.0.1:5173/api/local-test/demo/admin', {
        method: 'POST',
        headers: { Origin: 'https://example.invalid' }
      });
      assert.equal(denied.status, 403);
    } else
      server = process.argv.includes('--dev')
        ? await (await import('../../frontend/dev.mjs')).startDev(dbName)
        : await start(dbName);
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium' });
    const roles = {
      'Super administrator': 'Administrator',
      'Disaster administrator': 'Disaster administration',
      'Field worker': 'Field work',
      'NGO coordinator': 'NGO coordination',
      'Warehouse manager': 'Warehouse',
      Volunteer: 'Volunteer',
      Auditor: 'Response audit',
      Donor: 'My contributions'
    };
    for (const [label, title] of Object.entries(roles)) {
      const page = await browser.newPage({ viewport: { width: 375, height: 820 } });
      const errors = [];
      const axe = require.resolve('axe-core/axe.min.js', { paths: [__dirname + '/../../frontend'] });
      page.on('pageerror', (e) => errors.push(e.message));
      page.setDefaultTimeout(process.argv.includes('--local') ? 240000 : 10000);
      await page.goto('http://127.0.0.1:5173/login');
      const picker = page.getByRole('group', { name: 'Test roles' });
      await picker.waitFor();
      assert.equal(await picker.getByRole('button').count(), 8);
      if (label === 'Super administrator') {
        for (const width of [1440, 768, 375]) {
          await page.setViewportSize({ width, height: 850 });
          await page.evaluate(() => document.fonts.ready);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
          if (process.env.LAYOUT_DIR)
            await page.screenshot({
              path: process.env.LAYOUT_DIR + '/login' + width + '.png',
              fullPage: true
            });
        }
        await page.getByRole('button', { name: 'Sign in with email instead' }).click();
        await page.locator('#email').waitFor();
        await page.getByRole('button', { name: 'Back to test roles' }).click();
      }
      await picker.getByRole('button', { name: label, exact: true }).press('Enter');
      await page.getByRole('heading', { name: title, exact: true }).first().waitFor();
      await page.locator('.report-grid button').first().waitFor();
      for (const width of [375, 768, 1440]) {
        await page.setViewportSize({ width, height: 850 });
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          label + ' width ' + width
        );
        if (process.env.LAYOUT_DIR)
          await page.screenshot({
            path: process.env.LAYOUT_DIR + '/' + label.replaceAll(' ', '-') + width + '.png'
          });
      }
      await page.addScriptTag({ path: axe });
      const issues = await page.evaluate(async () =>
        (
          await window.axe.run({
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] }
          })
        ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)])
      );
      assert.deepEqual(issues, []);
      if (label === 'Field worker') {
        await page.getByRole('button', { name: 'Register household' }).click();
        const dialog = page.getByRole('dialog');
        const click = (name, root = dialog) => root.getByRole('button', { name, exact: true }).click();
        await dialog.locator('[name=name]').fill('Sample household');
        await dialog.locator('[name=place]').fill('North road');
        await dialog.locator('[name=familySize]').fill('4');
        await click('Next');
        await page.keyboard.press('Escape');
        await click('Register household', page);
        await click('Resume registration');
        await dialog.getByLabel('Water', { exact: true }).check();
        await click('Next');
        await page.context().setOffline(true);
        await click('Submit registration');
        await page.getByText('1 pending in this response').waitFor();
        await page.context().setOffline(false);
        await page.getByRole('button', { name: 'Sync now' }).click();
        await page.getByText('0 pending in this response').waitFor();
        await page.locator('.report-grid button').filter({ hasText: 'Registered households' }).click();
        await page.getByText('Sample household').first().waitFor();
        await click('Register household', page);
        await click('Detailed');
        await dialog.locator('[name=name]').fill('Sample household');
        await dialog.locator('[name=place]').fill('River road');
        await click('Next');
        await dialog.getByLabel('Current shelter').fill('Community hall');
        await click('Next');
        await click('Next');
        await dialog.getByText(/Possible duplicate/).waitFor();
        if (process.env.LAYOUT_DIR) await page.screenshot({ path: process.env.LAYOUT_DIR + '/review.png' });
        await click('Submit registration');
        const image = page.locator('.print-card');
        await image.waitFor();
        if (process.env.LAYOUT_DIR)
          await page.screenshot({ path: process.env.LAYOUT_DIR + '/household.png', fullPage: true });
        const png = Buffer.from((await image.getAttribute('src')).split(',')[1], 'base64');
        await click('Edit household', page);
        await dialog.locator('[name=name]').fill('Updated household');
        await click('Save changes');
        await page.getByRole('heading', { name: 'Updated household' }).waitFor();
        await click('Back to dashboard', page);
        await click('Search household', page);
        await dialog
          .getByLabel('Upload QR image')
          .setInputFiles({ name: 'card.png', mimeType: 'image/png', buffer: png });
        await page.waitForFunction(
          () => document.querySelector('[role=dialog] input:not([type=file])')?.value.length === 36
        );
        await dialog.locator('.hh-row').filter({ hasText: 'Updated household' }).click();
        await image.waitFor();
        // Exercise the live scanner with a synthetic stream of the generated card.
        await page.evaluate(async () => {
          const canvas = document.createElement('canvas');
          canvas.width = 840;
          canvas.height = 480;
          const img = document.querySelector('.print-card');
          await img.decode();
          canvas.getContext('2d').drawImage(img, 0, 0);
          navigator.mediaDevices.getUserMedia = async () => {
            const stream = canvas.captureStream(5);
            const timer = setInterval(() => {
              if (!stream.active) clearInterval(timer);
              else canvas.getContext('2d').drawImage(img, 0, 0);
            }, 200);
            return stream;
          };
        });
        await click('Back to dashboard', page);
        page.setDefaultTimeout(15000);
        await click('Scan QR card', page);
        await page.waitForFunction(
          () => document.querySelector('[role=dialog] input:not([type=file])')?.value.length === 36
        );
        await dialog.locator('.hh-row').filter({ hasText: 'Updated household' }).click();
        await image.waitFor();
        await click('Replace lost card', page);
        await click('Replace lost card');
        await page.waitForFunction(
          (src) =>
            document.querySelector('.print-card')?.src && document.querySelector('.print-card').src !== src,
          'data:image/png;base64,' + png.toString('base64')
        );
      }
      assert.deepEqual(errors, []);
      await page.close();
      console.log(label, 'passed');
    }
  } finally {
    await browser?.close();
    await server?.close();
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
