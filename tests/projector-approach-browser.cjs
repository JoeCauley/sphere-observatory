'use strict';

const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {session, executable} = require('./support/biome-browser.cjs');

async function verifyReturningRoof(page) {
  if (await page.evaluate(() => document.documentElement.classList.contains('field-full'))) {
    await page.evaluate(() => SphereFieldCamera.toggle());
    await page.waitForFunction(() => !document.documentElement.classList.contains('field-full'));
  }
  await page.getByRole('combobox', {name: 'Destination biome'}).selectOption('rolling-mill');
  await page.locator('#fullscreen').click();
  await page.locator('#stageFrame iframe').evaluate(f => f.contentDocument.querySelector('canvas').focus());
  await page.evaluate(() => {
    const probe = window.roofReleaseProbe = {overRoof: false, releaseTime: 0};
    function observe(t) {
      const f = document.querySelector('#stageFrame iframe'), api = f?.contentWindow.SphereBiome;
      if (f?.dataset.locationId === 'border-transport') {
        if (api?.pose().altitudeM > 23000) probe.overRoof = true;
      } else if (probe.overRoof) {
        probe.releaseTime = performance.timeOrigin + t;
        return;
      }
      requestAnimationFrame(observe);
    }
    requestAnimationFrame(observe);
  });
  const cdp = await page.context().newCDPSession(page), pictures = [];
  cdp.on('Page.screencastFrame', event => {
    cdp.send('Page.screencastFrameAck', {sessionId: event.sessionId}).catch(() => {});
    pictures.push({time: event.metadata.timestamp * 1000, jpeg: event.data});
    while (pictures.length > 160) pictures.shift();
  });
  try {
    await cdp.send('Page.startScreencast', {format: 'jpeg', quality: 78, maxWidth: 320, maxHeight: 180});
    await page.keyboard.press('g');
    await page.waitForFunction(() => roofReleaseProbe.releaseTime > 0, null, {timeout: 120000});
    await page.waitForTimeout(800);
    await cdp.send('Page.stopScreencast');
    const release = await page.evaluate(() => roofReleaseProbe.releaseTime);
    const around = pictures.filter(p => p.time >= release - 600 && p.time <= release + 650);
    assert(around.some(p => p.time < release) && around.some(p => p.time > release),
      'Need composed frames on both sides of the station departure');
    const change = await page.evaluate(async frames => {
      const canvas = document.createElement('canvas');
      canvas.width = 80; canvas.height = 45;
      const ctx = canvas.getContext('2d', {willReadFrequently: true});
      let previous, largest = 0;
      for (const frame of frames) {
        const img = new Image();
        img.src = 'data:image/jpeg;base64,' + frame.jpeg;
        await img.decode();
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        if (previous) {
          let sum = 0;
          for (let i = 0; i < pixels.length; i += 4) {
            sum += Math.abs(pixels[i] - previous[i]) + Math.abs(pixels[i+1] - previous[i+1]) +
              Math.abs(pixels[i+2] - previous[i+2]);
          }
          largest = Math.max(largest, sum / (canvas.width * canvas.height * 3));
        }
        previous = pixels;
      }
      return largest;
    }, around);
    assert(change < 20, 'Station roof flashed during departure. Mean adjacent RGB change was ' + change);
    console.log('Returning station roof', around.length, 'compositor pictures, maximum mean change', change);
  } finally {
    await cdp.detach();
  }
}

// These five poses span the actual approach between the Meadow frontage and the
// exterior roof. A drawing-buffer read from the station alone misses the sky and
// ground rendered by the parent, so inspect the composed Chromium picture.
(async () => {
  const server = await session();
  const browser = await chromium.launch({headless: true, executablePath: executable()});
  try {
    const context = await browser.newContext({viewport: {width: 1280, height: 720}});
    await server.attach(context);
    const page = await context.newPage();
    await page.goto(server.origin + '/?expedition=flight&weather=off&projection=off');
    const stage = '#stageFrame iframe';
    await page.waitForFunction(() => document.querySelector('#sceneLoading')?.hidden &&
      document.querySelector('#stageFrame iframe')?.contentWindow.SphereIndustryHost?.inspect()?.status === 'ready',
      null, {timeout: 180000});
    await page.locator('#stageFrame select[aria-label="Destination biome"]').selectOption('projector-0');
    await page.locator('#fullscreen').click();
    await page.waitForFunction(() => document.documentElement.classList.contains('field-full'));
    await page.locator(stage).evaluate(f => f.contentDocument.querySelector('canvas').focus());
    await page.keyboard.press('g');
    const readings = [];
    const lens = frame => {
      const w = frame.contentWindow, api = w.SphereBiome, canvas = w.document.querySelector('canvas');
      return {height: api.pose().altitudeM, backdrop: api.usesGeographicBackdrop(),
        fov: 2 * Math.atan(canvas.clientWidth / canvas.clientHeight / api.flightFocal()) * 180 / Math.PI,
        mainError: SphereApp.renderer.gl.getError(), packError: canvas.getContext('webgl2').getError()};
    };
    for (const altitudeM of [14286, 8628, 4294, 2431, 1938]) {
      // Follow a guided approach. Moving a free pilot by hand to the Meadow
      // side legitimately hands control to Meadow and changes its iframe.
      await page.waitForFunction(h => {
        const f = document.querySelector('#stageFrame iframe'), api = f?.contentWindow.SphereBiome;
        return f?.dataset.locationId === 'border-transport' && f.parentElement.style.opacity === '1' &&
          api?.inspect().scripted && api.pose().altitudeM <= h;
      }, altitudeM, {timeout: 250000});
      const optics = await page.locator(stage).evaluate(lens);
      assert(optics.height <= altitudeM && optics.height > 1786);
      assert.equal(optics.backdrop, true);
      assert(Math.abs(optics.fov - 75) < .05, 'The projector must keep the flight lens; measured '+optics.fov);
      assert.equal(optics.mainError, 0);
      assert.equal(optics.packError, 0);
      const image = await page.screenshot({type: 'png'});
      const picture = await page.evaluate(async png => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + png;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = 96; c.height = 54;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
        let black = 0, sum = 0, squares = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          const luma = .2126 * pixels[i] + .7152 * pixels[i+1] + .0722 * pixels[i+2];
          if (luma < 8) black++;
          sum += luma; squares += luma * luma;
        }
        const count = pixels.length / 4;
        return {blackFraction: black / count, contrast: Math.sqrt(squares / count - (sum / count) ** 2)};
      }, image.toString('base64'));
      assert(picture.blackFraction < .85 && picture.contrast > 3,
        'Geographic exterior disappeared at ' + altitudeM + ' m: ' + JSON.stringify(picture));
      readings.push({altitudeM: optics.height, ...picture});
    }
    await page.waitForFunction(() => !SphereStageFrame.flying &&
      SphereStageFrame.lastArrival?.status === 'arrived', null, {timeout: 60000});
    await page.evaluate(() => SphereStageFrame.returnToPlace(SphereBiomeLibrary.marks().find(m =>
      m.name.startsWith('Bay 0 projector') && m.name.endsWith('upper landing'))));
    const restored=await page.locator(stage).evaluate(lens);
    assert(Math.abs(restored.fov-75)<.05,'Saved projector landing restored a different lens: '+restored.fov);
    console.log('Projector exterior from Meadow to the roof', readings);
    await verifyReturningRoof(page);
  } finally {
    await browser.close();
    await server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
