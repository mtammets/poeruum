/* global document, innerWidth */
import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {chromium, expect} from '@playwright/test';

const origin = process.env.MALL_ORIGIN || 'http://kaubamaja.localhost:5177';
const output = 'output/character-viewer';
await mkdir(output, {recursive: true});
const browser = await chromium.launch({channel: 'chrome', headless: true});
const report = {errors: [], unexpectedRequests: [], characters: [], checks: []};
const context = await browser.newContext({viewport: {width: 1440, height: 1000}, permissions: ['clipboard-read', 'clipboard-write']});
context.on('page', page => page.on('pageerror', error => report.errors.push(error.message)));
context.on('request', request => {
  const url = new URL(request.url());
  if (url.protocol.startsWith('http') && (url.origin !== origin || url.pathname.startsWith('/api/'))) report.unexpectedRequests.push(url.href);
});
const page = await context.newPage();
const cameraState = page => new URLSearchParams(new URL(page.url()).hash.slice(1)).get('v')?.split(',').map(Number);
const settleLink = async page => {
  await expect.poll(() => cameraState(page)?.length).toBe(6);
  // The viewer commits drag/zoom gestures after a 250 ms quiet interval.
  await page.waitForTimeout(300);
};
const select = async id => {
  await page.locator(`.character-card[data-character="${id}"]`).click();
  await expect(page.locator('#viewport canvas')).toHaveAttribute('data-character', id);
};

try {
  const response = await page.goto(`${origin}/tegelased`);
  assert.equal(response.status(), 200);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('#viewport canvas')).toHaveAttribute('data-character', 'info');
  await expect(page.locator('iframe')).toHaveCount(0);
  await page.screenshot({path: `${output}/desktop.png`, animations: 'disabled'});

  // Every house character uses the real renderer, including tools and work poses.
  const staff = await page.locator('.character-card').evaluateAll(cards => cards.map(card => card.dataset.character));
  assert.equal(staff.length, 7);
  for (const id of staff) {
    await select(id);
    const poses = await page.locator('#pose option').evaluateAll(options => options.map(option => option.value));
    for (const pose of poses) {
      await page.locator('#pose').selectOption(pose);
      await expect(page.locator('#viewport canvas')).toHaveAttribute('data-pose', pose);
    }
    report.characters.push(id);
  }
  await page.locator('#pose').selectOption('still');
  await page.screenshot({path: `${output}/robot.png`, animations: 'disabled'});

  await select('info');
  await page.getByRole('button', {name: 'Eest', exact: true}).click();
  await expect(page.locator('[data-angle="front"]')).toHaveAttribute('aria-pressed', 'true');
  const front = await page.locator('#viewport').screenshot();
  await page.getByRole('button', {name: 'Tagant', exact: true}).click();
  const back = await page.locator('#viewport').screenshot();
  assert(!front.equals(back), 'Front and back must render different sides of the model');
  await page.getByRole('button', {name: 'Vasakult', exact: true}).click();
  await page.getByRole('button', {name: 'Paremalt', exact: true}).click();
  await page.getByRole('button', {name: 'Nägu', exact: true}).click();
  await expect(page.locator('[data-framing="face"]')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', {name: 'Eest', exact: true}).click();
  await page.screenshot({path: `${output}/face.png`, animations: 'disabled'});
  report.checks.push('Four sides and face close-up');

  await page.getByRole('button', {name: 'Lähtesta vaade', exact: true}).click();
  await settleLink(page);
  const initialCamera = cameraState(page), rect = await page.locator('#viewport canvas').boundingBox();
  const x = rect.x + rect.width * .45, y = rect.y + rect.height * .45;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 190, y + 50, {steps: 12});
  await page.mouse.up();
  await expect.poll(() => cameraState(page)?.[0]).not.toBe(initialCamera[0]);
  await settleLink(page);
  const orbitCamera = cameraState(page);
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -320);
  await expect.poll(() => cameraState(page)?.[2]).toBeLessThan(orbitCamera[2]);
  await settleLink(page);
  const zoomCamera = cameraState(page);
  await page.mouse.down({button: 'right'});
  await page.mouse.move(x + 80, y + 35, {steps: 8});
  await page.mouse.up({button: 'right'});
  await expect.poll(() => cameraState(page)?.[3]).not.toBe(zoomCamera[3]);
  await page.locator('#viewport canvas').focus();
  const beforeKeyboard = cameraState(page)[0];
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => cameraState(page)?.[0]).not.toBe(beforeKeyboard);
  report.checks.push('Mouse orbit, wheel zoom, right-button pan and keyboard rotation');

  await page.getByRole('button', {name: 'Automaatne pööramine', exact: true}).click();
  const turningA = await page.locator('#viewport canvas').screenshot();
  await page.waitForTimeout(250);
  const turningB = await page.locator('#viewport canvas').screenshot();
  assert(!turningA.equals(turningB), 'Automatic rotation must change the view');
  await page.getByRole('button', {name: 'Automaatne pööramine', exact: true}).click();
  await page.locator('#pose').selectOption('walk');
  await page.getByRole('button', {name: 'Esita liikumine', exact: true}).click();
  const movingA = await page.locator('#viewport canvas').screenshot();
  await page.waitForTimeout(250);
  const movingB = await page.locator('#viewport canvas').screenshot();
  assert(!movingA.equals(movingB), 'Walking must animate');
  await page.getByRole('button', {name: 'Peata liikumine', exact: true}).click();
  const pausedA = await page.locator('#viewport canvas').screenshot();
  await page.waitForTimeout(250);
  const pausedB = await page.locator('#viewport canvas').screenshot();
  assert(pausedA.equals(pausedB), 'Paused inspection must remain still');
  report.checks.push('Turntable, moving poses and stable pause');

  await page.getByRole('button', {name: 'Külastajad 120', exact: true}).click();
  for (let index = 0; index < 10; index++) {
    const ids = await page.locator('.character-card').evaluateAll(cards => cards.map(card => card.dataset.character));
    assert.equal(ids.length, 12);
    for (const id of ids) { await select(id); report.characters.push(id); }
    if (index < 9) await page.getByRole('button', {name: 'Järgmised külastajad', exact: true}).click();
  }
  await expect(page.getByRole('button', {name: 'Järgmised külastajad', exact: true})).toBeDisabled();
  await expect(page.locator('#selected-code')).toHaveText('K120');
  assert.equal(new Set(report.characters).size, 127);
  report.checks.push('All 127 character choices render');

  await page.locator('#pose').selectOption('tablet');
  await page.getByRole('button', {name: 'Tume taust', exact: true}).click();
  await page.getByRole('button', {name: 'Ruudustik', exact: true}).click();
  await page.getByRole('button', {name: 'Tagant', exact: true}).click();
  await page.getByRole('button', {name: 'Suurenda', exact: true}).click();
  await page.getByRole('button', {name: 'Kopeeri vaate link', exact: true}).click();
  const sharedUrl = await page.evaluate(() => navigator.clipboard.readText());
  assert.equal(sharedUrl, page.url());
  const savedCamera = cameraState(page);
  await page.reload();
  await expect(page.locator('#viewport canvas')).toHaveAttribute('data-character', 'visitor-120');
  await expect(page.locator('#pose')).toHaveValue('tablet');
  await expect(page.getByRole('button', {name: 'Tume taust', exact: true})).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#show-grid')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#page-number')).toHaveText('10 / 10');
  await settleLink(page);
  cameraState(page).forEach((value, index) => assert(Math.abs(value - savedCamera[index]) < .001));
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', {name: 'Salvesta pilt', exact: true}).click();
  const download = await downloadPromise;
  assert.match(download.suggestedFilename(), /^K120-visitor-120-tablet-.*\.png$/);
  await download.saveAs(`${output}/export.png`);
  report.checks.push('Copied view restores character, pose, camera, background and grid; PNG download');

  const mobileContext = await browser.newContext({viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true});
  const mobile = await mobileContext.newPage();
  mobile.on('pageerror', error => report.errors.push(error.message));
  await mobile.goto(`${origin}/tegelased`);
  await expect(mobile.locator('#viewport canvas')).toHaveAttribute('data-character', 'info');
  await mobile.screenshot({path: `${output}/mobile.png`, animations: 'disabled'});
  assert(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await settleLink(mobile);
  const touchCamera = cameraState(mobile), cdp = await mobileContext.newCDPSession(mobile);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: points.map(([x, y, id]) => ({x, y, id, radiusX: 2, radiusY: 2}))});
  await touch('touchStart', [[150, 290, 1]]);
  await touch('touchMove', [[235, 320, 1]]);
  await touch('touchEnd', []);
  await expect.poll(() => cameraState(mobile)?.[0]).not.toBe(touchCamera[0]);
  await settleLink(mobile);
  const beforePinch = cameraState(mobile);
  await touch('touchStart', [[120, 310, 1], [240, 310, 2]]);
  await touch('touchMove', [[90, 310, 1], [270, 310, 2]]);
  await touch('touchEnd', []);
  await expect.poll(() => cameraState(mobile)?.[2]).toBeLessThan(beforePinch[2]);
  await mobile.getByRole('button', {name: 'Kopeeri vaate link', exact: true}).click();
  const mobileSaved = cameraState(mobile);
  await mobile.reload();
  await expect(mobile.locator('#viewport canvas')).toHaveAttribute('data-character', 'info');
  await settleLink(mobile);
  cameraState(mobile).forEach((value, index) => assert(Math.abs(value - mobileSaved[index]) < .001));
  await mobile.setViewportSize({width: 360, height: 640});
  assert(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await mobile.screenshot({path: `${output}/mobile-small.png`, animations: 'disabled'});
  report.checks.push('Mobile layout, one-finger orbit, two-finger pinch and restored mobile view');
  await mobileContext.close();

  const unknown = await context.request.get(`${origin}/tegelased/missing.js`);
  assert.equal(unknown.status(), 404);
  const post = await context.request.post(`${origin}/tegelased`);
  assert.equal(post.status(), 405);
  const head = await context.request.head(`${origin}/tegelased`);
  assert.equal(head.status(), 200);
  assert.equal((await head.body()).length, 0);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.unexpectedRequests, []);
  report.checks.push('No external requests, mall APIs or JavaScript errors; static route methods');
  report.passed = true;
} finally {
  await writeFile(`${output}/verification.json`, JSON.stringify(report, null, 2));
  await browser.close();
}
console.log(JSON.stringify({passed: report.passed, characters: report.characters.length, checks: report.checks}, null, 2));
