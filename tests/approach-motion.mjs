import assert from 'node:assert/strict';
import {closingSpeed,firstSurface,limitApproach,advanceApproach} from '../packs/kit/approach-motion.mjs';

const level=()=>0, p={eastM:0,northM:0,altitudeM:36.7}, wall=x=>x>=28 && x<35;
assert.equal(firstSurface(p,[0,-1,0],90,level),35);
assert(firstSurface(p,[1,0,0],90,level,wall)<28.1);
assert.equal(firstSurface(p,[0,0,1],90,level,wall),Infinity);
assert.equal(closingSpeed(0,150),1.8);
assert(closingSpeed(7,150)<12 && closingSpeed(30,150)>19);
assert.equal(closingSpeed(Infinity,2e7),2e7);
for(const rate of [30,60,144]){
  const to={eastM:232,northM:100,altitudeM:1.7},from={eastM:0,northM:0,altitudeM:24000};
  const course={to,from};let f=0,t=0,last=0;
  while(f<1 && t<180){
    const sample=advanceApproach(course,1/rate);
    assert(sample.pos>=f && sample.pos<=1);f=sample.pos;t+=1/rate;last=course.speedMps;
  }
  assert.equal(f,1);assert(last<=3 && t>10 && t<100);
}
const held={};for(let i=0;i<123;i++)limitApproach(p,[0,-1,0],250,1/60,held,level,wall);
assert(Math.abs(held.commandMps-closingSpeed(35,250))<.05);
console.log('Braking respects the wall, parallel flight and ground clearance at 30, 60 and 144 Hz.');

const {orbitApproachKm}=await import('../geographic-flight.js');
const radius=149597870.7,start=[radius,0,0];
assert.equal(orbitApproachKm(radius,start,start),0);
assert.equal(orbitApproachKm(radius,start,[0,radius,0]),radius*.004);
assert(Math.abs(orbitApproachKm(radius,start,[radius,2.7,0])-.018*2.7)<1e-9);
