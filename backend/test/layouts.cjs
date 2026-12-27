// Called only inside the isolated browser walkthrough. Never snapshot real accounts.
const assert = require('node:assert/strict');
const axe = require.resolve('axe-core/axe.min.js', { paths: [__dirname + '/../../frontend'] });
module.exports = async function layouts(page, base, paths) {
  const failures = [];
  for (const path of paths) {
    await page.goto(base + '/' + path);
    await page.waitForFunction(
      () =>
        document.querySelector('main')?.innerText.trim().length &&
        !document.querySelector('main .animate-spin')
    );
    await page.evaluate(() => document.fonts.ready);
    assert.equal(new URL(page.url()).pathname, '/' + path);
    await page.addScriptTag({ path: axe });
    for (const theme of ['dark', 'light']) {
      await page.evaluate((theme) => (document.documentElement.dataset.theme = theme), theme);
      await page.waitForTimeout(350);
      const issues = await page.evaluate(async () =>
        (
          await window.axe.run({
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] }
          })
        ).violations.map((v) => [v.id, v.nodes.map((n) => n.target[0])])
      );
      if (issues.length) failures.push({ path, theme, issues });
      if (theme === 'dark' && process.env.LAYOUT_DIR)
        await page.screenshot({
          path: process.env.LAYOUT_DIR + '/' + (path || 'home') + 'Dark.png',
          animations: 'disabled'
        });
    }
    for (const width of [1440, 768, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(200);
      const excess = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (excess > 0) failures.push({ width, path, excess });
      if (process.env.LAYOUT_DIR)
        await page.screenshot({
          path: process.env.LAYOUT_DIR + '/' + (path || 'home') + width + '.png',
          animations: 'disabled'
        });
    }
    if (path === 'dashboard') {
      await page.getByRole('button', { name: 'Navigation' }).click();
      await page.getByRole('dialog').getByRole('link', { name: 'Register', exact: true }).waitFor();
      await page.keyboard.press('Escape');
      await page.getByRole('dialog').waitFor({ state: 'hidden' });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  }
  console.log('Layout checks', paths.length, JSON.stringify(failures));
  assert.deepEqual(failures, []);
};
