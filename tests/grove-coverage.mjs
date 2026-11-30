import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import atlas from '../sphere-atlas.js';
import {surveyJungle,surveyJungleGrove} from '../packs/super-jungle/1.0.0/survey.mjs';
import {districtFor} from '../packs/border-transport/0.10.0/survey.mjs';
import {surveyForestWalk} from '../packs/super-jungle/1.0.0/forest-walk.mjs';
import {rasterStand,width} from '../grove-coverage.mjs';
const require=createRequire(import.meta.url);
for(const n of ['math','collection','biomes','world-palette','world','field-sites','flight','surface-walk','ground-chunks'])require('../'+n+'.js');
const state={...SphereMath.defaultState(),seed:713,collection:true,radius:149597870.7,axisLat:63,axisLon:-28,waistWidth:20,layoutVersion:2};
const district=districtFor('sphere-ed6a59ab491a9a08','r10c0','r10c1',state.radius*1000);
for(const survey of [surveyJungle(state,district,'r10c0'),surveyJungleGrove(state)]){
 const o=survey.occurrence,s=surveyForestWalk(state,o,globalThis,district),tile=rasterStand(state,s);
 assert(tile.triangles>1000);let coverage=0;for(let i=3;i<tile.rgba.length;i+=4)coverage+=tile.rgba[i]/255;
 assert(coverage>150 && coverage<width**2*.8);
 const assigned={id:'native',plot:atlas.plotAt(o.latitude,o.longitude).index,occurrence:o,detailInstalled:false};
 assert.equal(atlas.ownerAt([assigned],o.latitude,o.longitude).id,'native');
 assert.equal(atlas.regionAt([assigned],o.latitude,o.longitude),null);
 const gap=o.gap.local,ix=Math.floor(((gap.eastM-tile.center[0])/tile.spanM+.5)*width),iy=Math.floor(((gap.northM-tile.center[1])/tile.spanM+.5)*width);
 if(ix>=0&&ix<width&&iy>=0&&iy<width)assert.equal(tile.rgba[4*(iy*width+ix)+3],0);
 console.log(o.id,tile.triangles,coverage.toFixed(1),'covered texels');
}
const near=1e-8;
for(const lat of [0,atlas.LIMIT-near,-atlas.LIMIT+near]){
 assert.equal(atlas.plotAt(lat,Math.PI).id,atlas.plotAt(lat,-Math.PI).id);
 assert.equal(atlas.plotAt(lat,Math.PI+near).id,atlas.plotAt(lat,-Math.PI+near).id);
 assert.equal(atlas.plotAt(lat,Math.PI-near).id,atlas.plotAt(lat,-Math.PI-near).id);
}
assert.equal(atlas.plotAt(atlas.LIMIT,0),null);
assert.equal(atlas.plotAt(-atlas.LIMIT,0),null);
