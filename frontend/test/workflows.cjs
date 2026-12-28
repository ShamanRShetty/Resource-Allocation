// Run against the Vite dev server. Only the API and camera are simulated.
const { chromium } = require(require.resolve('playwright-core', { paths: [__dirname + '/../../backend'] }));
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-unsafe-swiftshader']
  });
  try {
    const page = await browser.newPage({ baseURL: process.env.FRONTEND_URL || 'http://localhost:5173' });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('https://demotiles.maplibre.org/**', route => route.abort());
    await page.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/beneficiaries' && route.request().method() === 'POST') return route.abort();
      if (path === '/api/donor/verify/record') return route.fulfill({ json: { verified: true } });
      if (path === '/api/auth/login') return route.fulfill({ status: 401, json: { message: 'Invalid credentials' } });
      if (path === '/api/priority/dashboard') return route.fulfill({ json: { urgent: [], recentEscalations: [] } });
      return route.fulfill({ status: 503, json: { message: 'Service unavailable' } });
    });
    await page.goto('/');
    await page.getByText('Statistics are currently unavailable').waitFor();
    await page.goto('/login');
    await page.fill('#email', 'test@example.org');
    await page.fill('#password', 'incorrect-password');
    await page.click('button[type=submit]');
    await page.getByText('Invalid credentials').waitFor();
    const signIn = role => page.evaluate(role => sessionStorage.setItem('auth', JSON.stringify({
      token: 'test.'+btoa(JSON.stringify({exp:Date.now()/1000+900}))+'.test', user: { id: role, role, name: 'Test' }
    })), role);
    await signIn('donor');
    for (const path of ['/ledger', '/priority-dashboard']) {
      await page.goto(path);
      await page.waitForURL('**/dashboard');
      await page.getByText(/Failed to load dashboard/).first().waitFor();
      await page.getByRole('link', { name: 'Record donation' }).click();
      await page.waitForURL('**/donor-portal');
      await page.getByText(/Contribution data unavailable/).waitFor();
      assert.doesNotMatch(await page.innerText('body'), /\$0/);
    }
    await page.route('**/api/donor/stats', route => route.fulfill({
      json: { stats: {}, recentAidDistributions: [] }
    }));
    await page.getByRole('button', { name: 'Refresh' }).click();
    const hash = page.getByPlaceholder('Transaction hash');
    await hash.fill(' record ');
    await hash.press('Enter');
    const verified = page.getByText(/Verified on ledger/);
    await verified.waitFor();
    await hash.fill('another record');
    assert.equal(await verified.count(), 0, 'Old verification must clear when the input changes');
    await signIn('field_worker');
    await page.goto('/priority-dashboard');
    await page.getByText(/Map data unavailable/).waitFor();
    assert.equal(await page.getByText('Recalculate All').count(), 0);
    await page.goto('/field-worker');
    await page.getByText('Open Camera').click();
    await page.getByRole('button',{name:'Consent confirmed'}).click();
    await page.waitForFunction(() => document.querySelector('video')?.videoWidth > 0);
    await page.getByRole('button', { name: 'Capture', exact: true }).click();
    await page.locator('img[alt=Captured]').waitFor();
    await page.fill('input[name=name]', 'Test household');
    await page.click('button[type=submit]');
    await page.getByText(/Beneficiary queued for sync/).waitFor();
    await page.goto('/register');
    await page.getByRole('button', { name: 'Start Camera' }).click();
    await page.getByRole('button',{name:'Consent confirmed'}).click();
    await page.getByRole('button', { name: 'Capture Photo' }).click();
    await page.getByText('Photo captured').waitFor();
    // Synthetic camera and match responses exercise the browser contract only.
    let verificationCalls = 0;
    await page.route('**/api/beneficiaries?*', route => route.fulfill({ json: {
      beneficiaries: [{ _id: 'example-id', name: 'Camera Test', faceStatus: 'enrolled' }]
    }}));
    await page.route('**/api/logistics/resources?*', route => route.fulfill({json:{resources:[]}}));
    await page.route('**/api/aid/verify-biometric', route => {
      const body = route.request().postDataJSON();
      assert.equal(body.beneficiaryId, 'example-id');
      assert.match(body.faceImageData, /^data:image\/jpeg;base64,/);
      verificationCalls++;
      return route.fulfill({json:{verified: verificationCalls === 2, distance: verificationCalls === 2 ? 0.2 : 0.8}});
    });
    await page.goto('/aid-distribution');
    await page.getByPlaceholder('Search by name or ID...').fill('Camera');
    await page.getByRole('button',{name:'Search beneficiaries'}).click();
    await page.getByText('Camera Test',{exact:true}).click();
    assert.ok(await page.getByRole('button',{name:'Manual Override'}).isDisabled());
    for (const expected of [/Biometric verification failed/, /Live Face Match/]) {
      await page.getByRole('button',{name:'Verify with Face Scan'}).click();
    await page.getByRole('button',{name:'Consent confirmed'}).click();
      await page.waitForFunction(()=>document.querySelector('video')?.videoWidth > 0);
      await page.getByRole('button',{name:'Capture & Verify'}).click();
      await page.getByText(expected).first().waitFor();
    }
    assert.equal(verificationCalls,2);
    await page.unroute('**/api/beneficiaries?*');
    await page.unroute('**/api/logistics/resources?*');
    await signIn('admin');
    for (const [path, warning, misleading] of [
      ['/logistics', /Logistics data unavailable/, /No eligible requests/],
      ['/duplicate-reviews', /Service unavailable/, /Queue is Clear/],
      ['/recovery', /Could not refresh cases/, /No reports yet/],
      ['/ledger', /Could not load ledger/, /No entries/],
      ['/dashboard', /Failed to load dashboard/, /No inventory data/]
    ]) {
      await page.goto(path);
      await page.getByText(warning).first().waitFor();
      assert.doesNotMatch(await page.innerText('body'), misleading);
    }
    await page.goto('/priority-dashboard');
    await page.getByText('Recalculate All').click();
    await page.getByText(/Could not start recalculation/).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
