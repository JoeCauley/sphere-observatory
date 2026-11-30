'use strict';

const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {session, executable} = require('./support/biome-browser.cjs');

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
    await page.goto(server.origin + '/?expedition=flight&bay=0&weather=off&projection=off');
    const stage = '#stageFrame iframe';
    await page.waitForFunction(() => document.querySelector('#sceneLoading')?.hidden &&
      document.querySelector('#stageFrame iframe')?.contentWindow.SphereBiome?.inspect()?.projector,
      null, {timeout: 180000});
    await page.locator('#fullscreen').click();
    await page.waitForFunction(() => document.documentElement.classList.contains('field-full'));
    const angles = [
      [14286, -3446, .742, -.661], [8628, -1867, 1.174, -.289],
      [4294, -657, 1.505, -.005], [2431, -137, 1.647, .118],
      [1938, -1, 1.693, .145]
    ];
    const readings = [];
    for (const [altitudeM, frontage, yaw, pitch] of angles) {
      const optics = await page.locator(stage).evaluate(async (frame, sample) => {
        const {altitudeM, frontage, yaw, pitch} = sample;
        const w = frame.contentWindow, api = w.SphereBiome;
        const site = SphereBiomeLibrary.entry('border-transport').transport.sites.find(s => s.bay === 0);
        w.SphereBorderTrial.place({eastM: site.x - 2530.45, northM: -site.widthM / 2 + frontage,
          altitudeM, yaw, pitch, mode: 'flight'});
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const canvas = w.document.querySelector('canvas');
        return {height: api.pose().altitudeM, backdrop: api.usesGeographicBackdrop(),
          fov: 2 * Math.atan(canvas.clientWidth / canvas.clientHeight / api.flightFocal()) * 180 / Math.PI,
          mainError: SphereApp.renderer.gl.getError(), packError: canvas.getContext('webgl2').getError()};
      }, {altitudeM, frontage, yaw, pitch});
      assert(Math.abs(optics.height - altitudeM) < .1);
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
      readings.push({altitudeM, ...picture});
    }
    console.log('Projector exterior from Meadow to the roof', readings);
  } finally {
    await browser.close();
    await server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
