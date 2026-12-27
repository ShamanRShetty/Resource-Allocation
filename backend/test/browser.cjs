const { chromium } = require('playwright-core'),
  mongoose = require('mongoose'),
  express = require('express'),
  assert = require('node:assert/strict');
const root = require('node:path').resolve(__dirname, '../..');
process.env.JWT_SECRET = crypto.randomUUID();
const app = require(root + '/backend/server');

const ui = express();
ui.use((req, res, next) => (req.url.startsWith('/api/') ? app(req, res) : next()));
ui.use(express.static(root + '/frontend/dist'));
ui.use((req, res) => res.sendFile(root + '/frontend/dist/index.html'));
const dbName = 'relief_ui_' + crypto.randomUUID();
(async () => {
  await mongoose.connect('mongodb://127.0.0.1:27018/?directConnection=true', { dbName });
  const server = ui.listen(0, '127.0.0.1');
  let browser;
  try {
    const password = crypto.randomUUID();
    const User = require(root + '/backend/models/User');
    await User.create({ name: 'Local Test', email: 'test@example.org', role: 'admin', password });
    const base = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
      args: ['--enable-unsafe-swiftshader']
    });
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', (e) => {
      console.log('PAGE ERROR', e.message);
      errors.push(e.message);
    });
    page.on('response', (r) => {
      if (r.url().startsWith(base + '/api') && !r.ok()) errors.push(r.status() + ' ' + r.url());
    });
    await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
    if (process.env.CHECK_LAYOUTS)
      await require('./layouts.cjs')(page, base, ['', 'login', 'track', 'redeem']);
    await page.goto(base);
    await page.locator('h1').first().waitFor();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.goto(base + '/login');
    await page.fill('input[type=email]', 'test@example.org');
    await page.fill('input[type=password]', password);
    await page.click('button[type=submit]');
    await page.waitForURL('**/dashboard');
    // First visit to a lazy page must work without fetching its chunk from the server.
    await page.locator('main h1').first().waitFor();
    await ctx.setOffline(true);
    await page.goto(base + '/register');
    await page.locator('input[name=name]').waitFor();
    await page.reload();
    await page.fill('input[name=name]', 'Browser Test');
    await page.click('button[type=submit]');
    await page
      .getByText(/Saved on this device/)
      .first()
      .waitFor();
    console.log('offline registration saved');
    await ctx.setOffline(false);
    await page
      .getByText(/Synced 1/)
      .first()
      .waitFor();
    assert.equal(await mongoose.model('Beneficiary').countDocuments({ name: 'Browser Test' }), 1);
    console.log('synced');
    await page.goto(base + '/donor-portal');
    await page.fill('input[name=name]', 'Test water');
    await page.fill('input[name=quantity]', '8');
    await page.fill('input[name=unit]', 'bottles');
    await page.fill('input[name=unitValue]', '2');
    await page.getByRole('button', { name: 'Record donation' }).click();
    await page.getByText('Donation recorded in inventory').waitFor();
    await page.goto(base + '/recovery');
    await page.locator('select[name=beneficiaryId] option').nth(1).waitFor({ state: 'attached' });
    await page.selectOption('select[name=beneficiaryId]', { index: 1 });
    await page.fill('input[type=date]', '2025-01-01');
    await page.fill('textarea', 'Storm damage');
    await page.check('input[value=housing]');
    await page.getByRole('button', { name: 'Report loss' }).click();
    await page.getByText(/Report saved/).waitFor();
    await page.goto(base + '/aid-distribution');
    await page.getByText('Test water', { exact: true }).waitFor();
    await page.waitForFunction(() =>
      Object.keys(localStorage).some(
        (k) => k.endsWith(':families') && localStorage.getItem(k).includes('Browser Test')
      )
    );
    await ctx.setOffline(true);
    await page.reload();
    const search = page.getByPlaceholder('Search by name or ID...');
    await search.fill('Browser');
    await search.press('Enter');
    await page.getByText('Browser Test', { exact: true }).click();
    await page.getByRole('button', { name: /Manual Verification/ }).click();
    await page.getByPlaceholder(/village leader/).fill('Identity confirmed by local official');
    await page.getByRole('button', { name: 'Confirm Manual Verification' }).click();
    await page.getByText('Test water', { exact: true }).locator('../..').getByRole('button').click();
    await page.getByRole('button', { name: 'Distribute Aid' }).click();
    await page
      .getByText(/Pending server validation/)
      .first()
      .waitFor();
    await ctx.setOffline(false);
    await page
      .getByText(/Synced 1/)
      .first()
      .waitFor();
    assert.equal(await mongoose.model('AidLog').countDocuments(), 1);
    assert.equal((await mongoose.model('Resource').findOne()).availableQuantity, 7);
    console.log('queued distribution reconciled');

    for (const path of [
      'dashboard',
      'recovery',
      'aid-distribution',
      'field-worker',
      'logistics',
      'priority-dashboard',
      'donor-portal',
      'ledger',
      'duplicate-reviews',
      'track'
    ]) {
      await page.goto(base + '/' + path);
      await page.locator('main').waitFor();
      await page.waitForFunction(
        () =>
          document.querySelector('main')?.innerText.trim().length > 0 &&
          !document.querySelector('main .animate-spin')
      );
      assert.equal(await page.getByText(/Unable to load this page/).count(), 0, path);
      console.log(path, (await page.locator('main').innerText()).slice(0, 70));
    }
    await page.goto(base + '/operations');
    const add = async (values, choices) => {
      await page.getByRole('button', { name: 'Add record' }).click();
      for (const [name, value] of Object.entries(values))
        await page.fill('form input[name=' + name + ']', value);
      for (const [name, value] of Object.entries(choices))
        await page.selectOption('form select[name=' + name + ']', value);
      await page.getByRole('button', { name: 'Create record' }).click();
      await page.locator('form').waitFor({ state: 'hidden' });
    };
    const point = { longitude: '76', latitude: '10' };
    await add(
      { ...point, name: 'Storm', type: 'Cyclone', startDate: '2026-01-01' },
      { severity: 'high', phase: 'Response' }
    );
    await page.getByRole('button', { name: 'Organizations', exact: true }).click();
    await add(
      { ...point, name: 'Relief team', type: 'NGO', contact: 'Office' },
      { verificationStatus: 'verified' }
    );
    await page.getByRole('button', { name: 'Memberships' }).click();
    await add(
      {},
      {
        organization: { index: 1 },
        disaster: { index: 1 },
        user: { index: 1 },
        role: 'manager',
        access: 'write'
      }
    );
    await page.getByLabel('Active disaster').selectOption({ index: 1 });
    await add(
      { ...point, name: 'North camp', capacity: '20', occupancy: '5', contact: 'Office' },
      { status: 'open' }
    );
    await page.getByText('North camp').waitFor();
    await page.getByRole('button', { name: 'Warehouses' }).click();
    await add({ ...point, name: 'Central depot' }, { manager: { index: 1 }, status: 'open' });
    await page.getByText('Central depot').waitFor();
    await ctx.setOffline(true);
    await add({ ...point, name: 'Queued depot' }, { manager: { index: 1 }, status: 'open' });
    const retry = page.getByRole('button', { name: /Sync 1 pending/ });
    await retry.waitFor();
    await ctx.setOffline(false);
    await retry.click();
    await page.getByText('Queued depot').waitFor();
    if (process.env.CHECK_LAYOUTS)
      await require('./layouts.cjs')(page, base, [
        'dashboard',
        'register',
        'field-worker',
        'aid-distribution',
        'logistics',
        'donor-portal',
        'recovery',
        'ledger',
        'duplicate-reviews',
        'priority-dashboard',
        'operations',
        'account',
        'access'
      ]);
    await page.goto(base + '/access');
    await page.getByRole('button', { name: 'Issue invitation' }).waitFor();
    await page.goto(base + '/account');
    await page.getByRole('button', { name: 'Update profile' }).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('auth')), null);
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    const ended = page.waitForResponse((r) => r.url().endsWith('/auth/logout'));
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Sign out' }).click();
    assert.equal((await ended).status(), 200);
    await page.waitForURL('**/login');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('auth')), null);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.close();
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
