import assert from 'node:assert/strict';
import {airField,sampleAir,opticalDepth,airResponse} from '../packs/kit/local-air.mjs';
const pose={eastM:0,altitudeM:5,northM:0},eye=[0,0,-10],ray=[0,0,1];
const field={blobs:[{center:[0,0,0],radius:[2,3,4],k:.4}],density:1.1,wind:[2,0,0]};
assert.equal(opticalDepth(field,eye,ray,5),0);
const full=opticalDepth(field,eye,ray,20),half=opticalDepth(field,eye,ray,10);
assert(Math.abs(full-4*.4*16/15)<1e-12);
assert(Math.abs(half-full/2)<1e-12);assert.equal(opticalDepth(field,[3,0,-10],ray),0);
assert.equal(sampleAir(field,[0,0,0]).extinction,.4);
const options={source:[5,8,12],rolling:true},a=airField('infinite-industry',pose,5,options);
assert.deepEqual(a,airField('infinite-industry',pose,5,options));
assert.notDeepEqual(a.blobs,airField('infinite-industry',pose,6,options).blobs);
assert.equal(airField('infinite-industry',pose,5,{...options,power:false}).blobs.length,0);
for(const kind of ['super-jungle','rustwater-marsh','violet-labyrinth','sideways-city','infinite-meadow','station','vacuum']){
 const on=airField(kind,pose,12,{}),off=airField(kind,pose,12,{weather:false});
 assert.equal(off.blobs.length,0);assert.equal(on.density,off.density);
}
const vac=airField('vacuum',pose,55,options);
assert.equal(opticalDepth(vac,eye,ray),0);
assert.deepEqual(airResponse({pitch:1},sampleAir(vac,eye),[99,10,70],.016),[0,0]);
assert.deepEqual(airResponse({},sampleAir(a,eye),[99,10,70],.016,true),[0,0]);
console.log('Extent, solid clipping, reverse sightline, drift, working exhaust and zero vacuum force pass.');

const {denseAirAhead}=await import('../packs/kit/local-air.mjs');
const parcel={blobs:[{center:[12,0,0],radius:[5,2,2],k:.20}]};
assert(denseAirAhead(parcel,[0,0,0],[1,0,0])>7 && denseAirAhead(parcel,[0,0,0],[1,0,0])<12);
assert.equal(denseAirAhead(parcel,[0,4,0],[1,0,0]),Infinity);
assert.equal(denseAirAhead(parcel,[12,0,0],[1,0,0]),0);
