import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {surveyJungle,surveyJungleGrove} from '../packs/super-jungle/1.0.0/survey.mjs';
import {surveyForestWalk} from '../packs/super-jungle/1.0.0/forest-walk.mjs';
import {districtFor} from '../packs/border-transport/0.10.0/survey.mjs';
import * as rules from '../packs/border-transport/0.10.0/district.mjs';
const require=createRequire(import.meta.url);
for(const name of ['math','collection','biomes','world-palette','world','field-sites','flight','surface-walk'])require('../'+name+'.js');
const M=SphereMath,G=SphereGround,S=SphereSites;
const state={...M.defaultState(),seed:713,collection:true,radius:149597870.7,axisLat:63,axisLon:-28,waistWidth:20,layoutVersion:2};
const district=districtFor('sphere-ed6a59ab491a9a08','r10c0','r10c1',state.radius*1000);
G.setApronSurvey({district,parameters:{seed:713,radius:state.radius}},rules);
const cases=[surveyJungle(state,district,'r10c0'),surveyJungleGrove(state)];
for(const result of cases){
 const o=result.occurrence,stand=surveyForestWalk(state,o,globalThis,district),g=stand.network;
 assert(g);const s={...state,siteId:'biome-1',terrainRevision:2,siteRevision:2,siteAnchor:result.direction,terrainAnchor:result.direction,
  geometryDetail:true,jungleStand:stand,walkMode:true,position:M.mul(stand.fallen.direction,state.radius-.003)};
 const frame=G.frame(s),map=SphereCanopyGeometry.projection(frame,s,stand),datum=G.height(s,frame,...map.plane(...g.datum));
 const at=(x,z)=>{const [a,b]=map.plane(x,z);return [a,G.height(s,frame,a,b),b];};
 const floor=p=>{const v=frame.local(s.position);return {at:map.inverse(v[0],v[2]),foot:(v[1]-S.EYE-datum)*1000};};
 const go=(x,z,label)=>{
  let stall=0;const previous=floor();let last=previous.at,elapsed=0;
  for(;elapsed<4000;elapsed++){
   const v=floor(),dx=x-v.at[0],dz=z-v.at[1],range=Math.hypot(dx,dz);if(range<.11)break;
   s.forward=M.norm(M.add(M.mul(stand.chart.east,dx),M.mul(stand.chart.north,dz)));
   SphereLanding.step(s,new Set(['KeyW']),Math.min(.05,range/4.5));
   const now=floor();
   if(Math.hypot(now.at[0]-last[0],now.at[1]-last[1])<.0005)stall++;else stall=0;
   assert(stall<9,label+' blocked '+JSON.stringify({target:[x,z],position:now,start:previous}));last=now.at;
  }
  assert(elapsed<4000,label+' did not converge');return floor();
 };
 const first=g.paths[0].nodes[0],p=at(first[0],first[2]);p[1]+=S.EYE+.00002;s.position=frame.world(p);
 G.neighbourhood(s);s.walkPosition=p;let count=0,maxErr=0;
 const route=g.paths.flatMap(r=>r.nodes.map(n=>({node:n,name:r.name})));
 for(const dir of [1,-1])for(const {node:[x,y,z],name} of dir===1?route:[...route].reverse()){
   const v=go(x,z,name+' '+dir+' '+count++),target=y+(1-Math.min(1,y/3))*(at(x,z)[1]-datum)*1000;
   maxErr=Math.max(maxErr,Math.abs(v.foot-target));assert(Math.abs(v.foot-target)<.78,name+' wrong floor '+JSON.stringify({v,target,x,z}));
 }
 for(const [x,z] of [g.entrance,g.bank,g.exit])go(x,z,'warren floor');
 assert.deepEqual(surveyForestWalk({...state,time:9},o,globalThis,district).network,g);
 // Rebase the chart so a fine-cell boundary falls through this bough. Cast down onto
 // each tread edge, then down from below it to resolve the bank under the same address.
 const bank=g.bank,bankLocal=map.plane(...bank),anchor=M.norm(frame.world([bankLocal[0],0,bankLocal[1]]));
 G.dispose();const seam={...s,terrainAnchor:anchor,siteAnchor:anchor,position:M.mul(anchor,state.radius-.003)};
 const seamFrame=G.frame(seam),coords=SphereCanopyGeometry.projection(seamFrame,seam,stand),treadDatum=G.height(seam,seamFrame,...coords.plane(...g.datum));
 const tiles=G.neighbourhood(seam),bearing=g.paths[1].id;
 const surface=(x,z,from)=>{const limit=.060;let nearest=Infinity;const [a,b]=coords.plane(x,z);
   for(const tile of tiles){const h={};const hit=S.rayBVH([a,from,b],[0,-1,0],tile.bvh,limit,h);if(h.normal)nearest=Math.min(nearest,hit);}
   return (from-nearest)*1000;};
 assert(tiles.filter(t=>t.ground.props.includes(bearing)).length>=2,'A crossing must emit into the cells that own its spans');
 for(const side of [-1,1])for(const off of [-.9,.9]){
  const x=bank[0]+side*g.axis[0]*.8+off*g.perp[0],z=bank[1]+side*g.axis[1]*.8+off*g.perp[1];
  const top=surface(x,z,treadDatum+(g.forkH+.4)/1000);
  assert(Math.abs(top-treadDatum*1000-g.forkH)<.13,'Clear 1.8 metre tread across the seam');
 }
 const floorHeight=surface(...bank,treadDatum+.001),roofStart=treadDatum+.0024;
 assert(Math.abs(floorHeight-treadDatum*1000)<.25);
 const floorToHead=tiles.some(tile=>{const [x,z]=coords.plane(...bank),hit={};
   S.rayBVH([x,roofStart,z],[0,-1,0],tile.bvh,.0021,hit);return !!hit.normal;});
 assert(!floorToHead,'The bank needs 2.4 m of unobstructed headroom');
 // Start on the near edge, walk sideways and let gravity settle without issuing a flight command.
 const bankPos=coords.plane(...bank);
 seam.walkPosition=[bankPos[0],treadDatum+g.forkH*.001+S.EYE+.00009,bankPos[1]];
 seam.position=seamFrame.world(seam.walkPosition);seam.forward=M.norm(M.add(M.mul(stand.chart.east,g.axis[0]),M.mul(stand.chart.north,g.axis[1])));
 for(let i=0;i<30;i++)SphereLanding.step(seam,new Set(['KeyD']),.05);
 for(let i=0;i<55;i++)SphereLanding.step(seam,new Set(),.05);
 assert(seam.walkMode&&seam.walkPosition[1]<treadDatum+(g.forkH-2)*.001,'Stepping off the bough must lose that support');
 const supports=g.paths.map(route=>({id:route.name,grade:route.grade,length:route.length}));
 console.log('PASS',g.id,{count,maxErr,supports,bytes:G.info.bytes});G.dispose();assert.equal(G.info.bytes,0);
}