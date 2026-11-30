'use strict';

const { fixture } = require('./support/apartment-register.cjs');
const { chromium, options, viewport, start, mainReady, ready, walk, fs, assert } = require('./support/apartment-field.cjs');

const destination = 'border-transport/r13c0/r13c51';
const source = process.env.SPHERE_FIELD_STORE;

function observeFlight(destination) {
  const stage = SphereStageFrame;
  const start = SphereApp.cameraSample().position.slice();
  const trace = window.orchardFlight = {
    throughDoor: false, lift: null, liftSounds: [], liftGainAtJump: null, largestPreparationMoveKm: 0,
    hiddenReceiverFrames: 0, hiddenReceiverOwnedAtlas: false
  };
  const voice = SphereStageVoices.lift, jump = SphereStageVoices.jump;
  let engine;
  SphereStageVoices.lift = function(...args) {
    trace.liftSounds.push(document.querySelector('#stageFrame iframe')?.contentWindow.SphereBiome?.pose());
    engine = args[1];
    return voice.apply(this, args);
  };
  SphereStageVoices.jump = function(...args) {
    trace.liftGainAtJump = engine?.gain.value;
    return jump.apply(this, args);
  };
  let underway = false;
  function sample() {
    if (!stage.flying && underway) { SphereStageVoices.lift = voice; SphereStageVoices.jump = jump; return; }
    if (stage.flying) {
      underway = true;
      const frame = document.querySelector('#stageFrame iframe');
      const pose = frame?.contentWindow.SphereBiome?.pose();
      if (frame?.dataset.locationId === 'infinite-new-york' && pose) {
        if (pose.mode === 'walk') {
          const delta = SphereApp.cameraSample().position.map((v, i) => v - start[i]);
          trace.largestPreparationMoveKm = Math.max(trace.largestPreparationMoveKm, Math.hypot(...delta));
          if (pose.northM > -.4 && pose.northM < .4 && pose.eastM > -2.29 && pose.eastM < -.81) trace.throughDoor = true;
        } else if (!trace.lift) {
          trace.lift = pose;
        }
      } else if (frame?.dataset.locationId === destination && frame.parentElement.style.opacity === '0' && !stage.cameraHost) {
        trace.hiddenReceiverFrames++;
        if (stage.livePosition(SphereApp.getState())) trace.hiddenReceiverOwnedAtlas = true;
      }
    }
    requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
}

async function stationaryArrival() {
  const {dir, file} = fixture(source,{empty:true});
  let server, browser, resumeExterior;
  try {
    if (source && fs.existsSync(source + '.furnishings')) {
      fs.cpSync(source + '.furnishings', file + '.furnishings', {recursive: true});
    }
    server = await start({storePath: file});
    browser = await chromium.launch(options);
    const page = await browser.newPage({viewport});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const address = server.origin + '/?apartment=1A&trip=date-line';
    await page.goto(address);
    await mainReady(page);
    const apartment = await ready(page);
    await walk(apartment, -1.55, -1.68);
    await walk(apartment, -2.42, -5.10);
    const from = await apartment.evaluate(() => SphereBiome.pose());
    assert(from.northM < -4 && from.mode === 'walk', 'Depart from inside 1A');

    // Keep the real exterior import pending until the player stops near the service door.
    let requested = false;
    const barrier = new Promise(resolve => { resumeExterior = resolve; });
    await page.route('**/packs/sideways-city/*/exterior.mjs', async route => {
      requested = true;
      await barrier;
      await route.continue();
    });
    const picker = page.getByRole('combobox', {name: 'Destination biome'});
    await picker.selectOption({label: 'Date Line Exchange'});
    assert.equal(await picker.inputValue(), destination);
    await page.evaluate(observeFlight, destination);
    await page.getByRole('button', {name: 'Fly there', exact: true}).click();
    await page.waitForFunction(id => {
      const stage = SphereStageFrame, receipt = stage.lastArrival;
      return !stage.flying && receipt?.to === id && receipt.from === 'infinite-new-york' &&
        receipt.route === 'fly' && receipt.status === 'arrived';
    }, destination, {timeout: 180000});
    const flight = await page.evaluate(() => window.orchardFlight);
    assert(flight.throughDoor, 'The traveler must walk through the physical doorway before lifting off');
    assert(flight.lift && flight.lift.northM > 4 && flight.lift.altitudeM < 4, 'Lift-off starts on the sidewalk');
    assert.equal(flight.liftSounds.length, 1, 'One audible ascent cue per departure');
    const cue = flight.liftSounds[0];
    assert(cue.mode === 'flight' && cue.northM > 4 && cue.altitudeM > 1.79 && cue.altitudeM < 3,
      'The ascent sound begins as the pilot gains height above the sidewalk');
    assert.equal(flight.liftGainAtJump, 0, 'The climb has faded before the crossing charge begins');
    assert(flight.largestPreparationMoveKm < .001, 'Preparing the receiving view must leave the departure camera in place');
    assert(flight.hiddenReceiverFrames > 0 && !flight.hiddenReceiverOwnedAtlas, 'The hidden destination must not own the Atlas position');
    const station = await ready(page, destination);
    const socket = await page.evaluate(async id => {
      const stage = SphereStageFrame, location = SphereBiomeLibrary.entry(id);
      const {station} = await stage.stationExterior(location.transport.origin, true);
      const service = station.routes.find(r => r.id === 'service');
      const face = stage.stationFrontages(location.transport, station, service)[0];
      return {wallNorth: -station.widthM / 2, doorEast: service.nearDoor[0], station: station.address.key,
        aperture: station.address.key + '/0/service', city: face.instanceId, plot: face.plotId};
    }, destination);
    assert.equal(socket.city, 'sideways-city');
    assert.equal(socket.plot, 'r13c0');
    await station.locator('canvas').first().focus();
    await page.keyboard.press('KeyF');
    await station.waitForFunction(() => SphereBiome.pose().mode === 'walk');
    await page.keyboard.down('KeyW');
    try {
      await station.waitForFunction(north => SphereBiome.pose().northM >= north - 3, socket.wallNorth, {timeout: 15000});
    } finally {
      await page.keyboard.up('KeyW');
    }
    const observe = () => station.evaluate(() => {
      const api = SphereBiome, info = api.inspect(), gl = document.querySelector('canvas').getContext('webgl2');
      return {eye: api.pose(), station: info.station, picture: info.habitatWindow,
        held: parent.SphereStageFrame.heldNavigation, gl: gl.getError(), lost: gl.isContextLost()};
    });
    const stopped = await observe();
    assert(stopped.eye.northM < socket.wallNorth && Math.abs(stopped.eye.eastM - socket.doorEast) < 1);
    assert.deepEqual(stopped.held, []);
    assert(requested && stopped.picture.pending, 'The correct exterior should already be loading on the stopped approach');
    resumeExterior();
    await station.waitForFunction(({city, aperture}) => {
      const w = SphereBiome.inspect().habitatWindow;
      return w.id === city && w.aperture === aperture && w.mode === 'exterior' && w.draws > 0 && !w.pending && !w.error;
    }, socket, {timeout: 20000});
    const settled = await observe();
    assert.deepEqual(settled.eye, stopped.eye);
    assert.deepEqual(settled.held, []);
    assert.equal(settled.station, socket.station);
    assert.equal(settled.gl, 0);
    assert.equal(settled.lost, false);
    assert.deepEqual(errors, []);
    console.log('PASS 1A flight to Date Line Exchange, City exterior drawn with all keys released', socket.aperture);

    // Replay with the actual exterior available during flight. The closest
    // entrance changes three times as the pilot banks along the same City.
    await page.goto(address + '&start=room');
    await mainReady(page);
    await ready(page);
    await picker.selectOption({label: 'Date Line Exchange'});
    await page.evaluate(id => {
      const trace = window.cityApproach = {doors: [], firstDrawM: 0, lostCityFrames: 0, overhead: {}};
      function sample() {
        const frame = document.querySelector('#stageFrame iframe');
        const api = frame?.contentWindow.SphereBiome;
        if (frame?.dataset.locationId === id && frame.parentElement.style.opacity !== '0' && api?.pose) {
          const height = api.pose().altitudeM;
          const w = api.inspect().habitatWindow;
          const city = w?.id === 'sideways-city' && w.mode === 'exterior' && w.draws > 0 && !w.error;
          if (city && !trace.firstDrawM) trace.firstDrawM = height;
          for (const metre of [20000, 12000, 8000, 4000, 1000]) {
            if (!trace.overhead[metre] && height <= metre) trace.overhead[metre] = {
              height, pitch: api.pose().pitch, focal: api.flightFocal(), opacity: city ? w.exteriorWeight : 0
            };
          }
          if (height <= 2500 && height >= 100) {
            if (!city || w.exteriorWeight < .99) trace.lostCityFrames++;
            else if (!trace.doors.includes(w.aperture)) trace.doors.push(w.aperture);
          }
          if (height < 4) return;
        }
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    }, destination);
    await page.getByRole('button', {name: 'Fly there', exact: true}).click();
    await page.waitForFunction(id => !SphereStageFrame.flying && SphereStageFrame.lastArrival?.to === id &&
      SphereStageFrame.lastArrival.status === 'arrived', destination, {timeout: 180000});
    const approach = await page.evaluate(() => window.cityApproach);
    assert(approach.firstDrawM > 20000, 'The City must already be drawing at 20 km. First draw was '+approach.firstDrawM+' m');
    // Pitches in degrees from a direct 1A-to-City flight, matched by eye height.
    for (const [metre, degrees] of [[20000,-57], [12000,-54], [8000,-51], [4000,-46], [1000,-37]]) {
      const sample = approach.overhead[metre];
      assert(sample && sample.opacity >= (metre === 20000 ? .75 : .99), 'City coverage at '+metre+' m');
      assert(Math.abs(sample.pitch*180/Math.PI-degrees) < 2, 'Direct City descent pitch at '+metre+' m');
      assert.equal(sample.focal, 1.19);
    }
    assert.deepEqual(approach.doors.map(key => key.split('/').pop()), ['trunk', 'heavy', 'carrier', 'service']);
    assert.equal(approach.lostCityFrames, 0, 'Flying past a different entrance must not replace the City with regional ground');
    assert.deepEqual(errors, []);
    console.log('PASS sidewalk departure, Atlas camera ownership, and uninterrupted City across all four approaches', approach);
  } finally {
    resumeExterior?.();
    await browser?.close();
    await server?.close();
    fs.rmSync(dir, {recursive: true, force: true});
  }
}

stationaryArrival().catch(error => {console.error(error); process.exitCode = 1;});
