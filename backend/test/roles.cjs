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
        method: 'POST', headers: { Origin: 'https://example.invalid' }
      });
      assert.equal(denied.status, 403);
    } else server = process.argv.includes('--dev')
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
        for (const [name, value] of Object.entries({
          name: 'Sample household',
          householdId: 'H1',
          familySize: '4',
          dependents: '2',
          longitude: '75',
          latitude: '12',
          vulnerabilityScore: '83'
        }))
          await dialog.locator('[name=' + name + ']').fill(value);
        await page.context().setOffline(true);
        await dialog.getByRole('button', { name: 'Register household' }).click();
        await page.getByText('1 pending in this response').waitFor();
        await page.context().setOffline(false);
        await page.getByRole('button', { name: 'Sync now' }).click();
        await page.getByText('0 pending in this response').waitFor();
        await page.locator('.report-grid button').filter({ hasText: 'Registered households' }).click();
        await page.getByText('Sample household').waitFor();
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
