// Run with Playwright and Chromium: node tests/bear-walks.cjs
// Set CHROME_BIN to use an existing Chrome or Chromium executable.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function check(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('requestfailed', request => errors.push(request.url()));
  await page.goto(pathToFileURL(path.resolve(__dirname, '../bear-revenge.html')).href);
  // Sample the actual rendered frames deterministically, independent of CPU speed.
  await page.evaluate(() => {
    Math.random = () => .5; // Avoid the random puddle slip.
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      const motion = animate.apply(this, args);
      if (this.closest('.tile')) {
        motion.pause();
        motion.currentTime = 0;
      }
      return motion;
    };
  });
  const click = name => page.getByRole('button', {name, exact:true}).evaluate(el => el.click());
  const tile = name => page.locator('.tile[title^="' + name + ' · "]');
  const walking = name => tile(name).locator('span.unit-sprite');
  const finish = () => page.evaluate(() => document.getAnimations().forEach(a => a.finish()));
  async function sample(name, clip, distance) {
    await walking(name).waitFor();
    const result = await walking(name).evaluate(actor => {
      const origin = actor.closest('.tile');
      const cell = origin.getBoundingClientRect();
      const pitch = origin.nextElementSibling.getBoundingClientRect().left - cell.left;
      const samples = [.1, .5, .9].map(t => {
        for (const a of origin.getAnimations({subtree:true})) a.currentTime = a.effect.getTiming().duration * t;
        const r = actor.getBoundingClientRect();
        return (r.left + r.width/2 - cell.left - cell.width/2) / pitch;
      });
      return {sheet:getComputedStyle(actor).backgroundImage, samples};
    });
    assert.ok(result.sheet.includes('model-' + clip + '.webp'), name + ' used ' + result.sheet);
    for (const fraction of result.samples.map(x => x / distance)) {
      assert.ok(fraction > 0 && fraction < 1, name + ' moved outside its path');
    }
    assert.ok(Math.abs(result.samples[1] / distance - .5) < .03, name + ' wrong midpoint');
  }

  await page.locator('#chapter-continue').click();
  await page.locator('#talk-next').click();
  for (const [name,clip] of [
    ['Nga Htoo','htoo-full-walk'], ['Nga Nyo','nyo-full-walk'],
    ['Nga Kyan','kyan-rig-walk_forward_enemy_facing'], ['Nga Kan','kan-full-walk'],
    ['Nga Than','than-startled-walk'], ['Mae Pan','pan-full-walk']
  ]) await sample(name,clip,2);
  await page.locator('#skip-chase').click();
  await finish();
  assert.equal(await page.locator('.tile.occupied').count(), 12);

  for (const [name,clip,dx] of [
    ['Nga Kan','kan-full-walk',1], ['Nga Than','than-full-walk',-1],
    ['Nga Htoo','htoo-full-walk',-1], ['Nga Nyo','nyo-full-walk',-1], ['Mae Pan','pan-full-walk',-1]
  ]) {
    await click(name);
    await click('Move');
    const origin = await tile(name).evaluate(t => [...document.querySelectorAll('.tile')].indexOf(t));
    const target = page.locator('.tile').nth(origin + dx);
    assert.ok(await target.evaluate(t => t.classList.contains('move')), name + ' destination blocked');
    await target.evaluate(t => t.click());
    await sample(name,clip,dx);
    await finish();
    await page.locator('#actions button').first().waitFor();
    assert.ok((await target.getAttribute('title')).startsWith(name + ' · '));
  }

  const measurePan = () => tile('Mae Pan').locator('img.unit-sprite').evaluate(async sprite => {
    await sprite.decode();
    const rect = sprite.getBoundingClientRect();
    const height = Math.min(rect.height, rect.width * sprite.naturalHeight / sprite.naturalWidth);
    return [height, rect.bottom - sprite.closest('.tile').getBoundingClientRect().bottom, getComputedStyle(sprite).scale];
  });
  const standing = await measurePan();
  await click('Def');
  await tile('Mae Pan').locator('img.guarding').waitFor();
  assert.deepEqual(await measurePan(), standing, 'Mae Pan changed size, footing or facing in Def');
  assert.deepEqual(errors, []);
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:920}});
    page.setDefaultTimeout(6000);
    await check(page);
    console.log('Brother Bear chase, board travel and Mae Pan guard passed.');
  } finally {
    await browser.close();
  }
})();
