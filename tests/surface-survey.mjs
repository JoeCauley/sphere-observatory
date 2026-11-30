import assert from 'node:assert/strict';
import fs from 'node:fs';
import {sites,bakeSite,tileSpanM,tileWidth,worksSurface} from '../surface-survey.mjs';
import {at} from '../packs/infinite-industry/1.4.1/mill-site.js';
import {transfer} from '../packs/infinite-industry/1.4.1/transfer.js';
import {project,unproject} from '../packs/kit/surface-route.js';
const assets=new URL('../assets/surface-survey/',import.meta.url);
const survey=JSON.parse(fs.readFileSync(new URL('survey.json',assets)));
for(const [i,site] of sites.entries()){
  const data=bakeSite(site);
  assert.deepEqual(Buffer.from(data.rgba),fs.readFileSync(new URL(site.id+'.rgba',assets)));
  assert.deepEqual(survey[i].mean,data.mean);
  assert.equal(data.rgba.length,tileWidth*tileWidth*4);
}
const frontage=survey.filter(site=>site.station);
assert.equal(frontage.length,2);
assert.notDeepEqual(frontage[0].center,frontage[1].center);
assert(frontage.every(site=>site.roots>0 && site.world==='sphere-ed6a59ab491a9a08'));
const mill=worksSurface(...at(.55,1.43));
assert.equal(mill.owner,transfer.destination);
assert(mill.height>50,'The forming stand contributes its actual envelope');
for(const lon of [-Math.PI+1e-10,Math.PI-1e-10])for(const lat of [.1,1.28,-1.28]){
  const home={latitude:lat,longitude:lon},xy=[tileSpanM*.44,-tileSpanM*.31];
  const at=unproject(home,...xy,149597870700);
  const back=project(home,at.latitude,at.longitude,149597870700);
  assert(Math.hypot(back.eastM-xy[0],back.northM-xy[1])<.0002);
}
console.log('Survey rasters match the mill solids, Meadow heights and color, including subpixel averages and chart seams.');
