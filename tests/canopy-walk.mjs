import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {findOpening,insideWarren} from '../packs/super-jungle/1.0.0/canopy-flight.mjs';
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
const habits=[];
for(const result of cases){
 const o=result.occurrence,stand=surveyForestWalk(state,o,globalThis,district),g=stand.network;
 assert(g);habits.push([g.habit,g.vaults.length,g.paths[2].nodes.length]);const s={...state,siteId:'biome-1',terrainRevision:2,siteRevision:2,siteAnchor:result.direction,terrainAnchor:result.direction,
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
 const soilTiles=G.neighbourhood(s);s.walkPosition=p;let count=0,maxErr=0;
 globalThis.window??=globalThis;require('../instanced-environment.js');require('../packs/super-jungle/1.0.0/ground-plants.js');
 const plants=SphereGrovePlants.garden(s,stand).patches.flatMap(p=>p.instances);
 for(const plant of plants.filter((_,i)=>i%23===0)){
  const [x,y,z]=plant.origin,tile=soilTiles.find(t=>{const b=t.ground.bounds;return t.ground.soilOffsets&&x>=b[0]&&x<b[2]&&z>=b[1]&&z<b[3];});
  assert(tile);const {bounds,soilOffsets}=tile.ground,n=tile.chunk.cells,col=Math.floor((x-bounds[0])*n/(bounds[2]-bounds[0])),row=Math.floor((z-bounds[1])*n/(bounds[3]-bounds[1])),cell=row*n+col,triangles=[];
  for(let k=soilOffsets[cell]*11;k<soilOffsets[cell+1]*11;k+=33)triangles.push([0,11,22].map(i=>[tile.vertices[k+i],tile.vertices[k+i+1],tile.vertices[k+i+2]]));
  const hit={},d=S.rayBVH([x,1,z],[0,-1,0],S.packBVH(triangles),Infinity,hit);
  assert(hit.normal&&Math.abs(y-(1-d))<=.000006,'A planted root should meet the rendered soil');
 }
 SphereGrovePlants.clear();
 const route=g.paths.flatMap(r=>r.nodes.map(n=>({node:n,name:r.name})));
 for(const dir of [1,-1]){
  for(const {node:[x,y,z],name} of dir===1?route:[...route].reverse()){
   const v=go(x,z,name+' '+dir+' '+count++),target=y+(1-Math.min(1,y/3))*(at(x,z)[1]-datum)*1000;
   maxErr=Math.max(maxErr,Math.abs(v.foot-target));assert(Math.abs(v.foot-target)<.78,name+' wrong floor '+JSON.stringify({v,target,x,z}));
  }
  if(dir===1){
   const toe=g.paths[3].nodes.at(-1),f=stand.fallen,tip=[f.local.eastM+f.lengthM*Math.cos(f.angle),f.local.northM+f.lengthM*Math.sin(f.angle)];
   assert(Math.hypot(toe[0]-tip[0],toe[2]-tip[1])<=10,'The returning limb must reach the far end of the fallen giant');
   for(const [x,z] of [...g.groundReturn,g.bank,g.exit,g.bank,...g.groundReturn.slice().reverse()])go(x,z,'closed ground return');
  }
 }
 for(const [x,z] of [g.entrance,g.bank,g.exit])go(x,z,'warren floor');
 // The scripted departure uses these same waist/head rays and the ordinary walker.
 const local=p=>{const [x,z]=map.plane(p.eastM,p.northM);return frame.world([x,p.altitudeM*.001,z]);};
 const feetAt=(x,z)=>at(x,z)[1]*1000,up=frame.basis[1];
 const headroom=p=>[[0,0],[.62,0],[-.62,0],[0,.62],[0,-.62]].every(([x,z])=>{
   const eye=M.add(local(p),M.add(M.mul(frame.basis[0],x*.001),M.mul(frame.basis[2],z*.001)));
   return !Number.isFinite(SphereLanding.probe(s,eye,up,.070).distance);
 });
 const shoulder=(a,b)=>{const origin=local(a),delta=M.sub(local(b),origin),length=M.length(delta);
   return [-1.10,0,.23].every(h=>!Number.isFinite(SphereLanding.probe(s,M.add(origin,M.mul(up,h*.001)),M.mul(delta,1/length),length+.00018).distance));};
 go(...g.bank,'walk underneath the roof');
 const below={eastM:g.bank[0],northM:g.bank[1],altitudeM:feetAt(...g.bank)+1.7,mode:'walk'};
 assert(!headroom(below),'The starting bank should be covered');
 const gap=findOpening(below,g.perp,feetAt,p=>!insideWarren(g,p)&&headroom(p),shoulder);assert(gap&&!insideWarren(g,gap)&&headroom(gap),'A real opening must lead into a clear air column');
 go(gap.eastM,gap.northM,'departing through the warren');
 // At a bank-side Atlas mark the perpendicular bearing meets the pool slope.
 // Walk the alternative route through the room's actual opening before lift-off.
 const bankSide=g.bank.map((v,i)=>v+1.05*g.axis[i]+1.48*g.perp[i]);
 go(...bankSide,'bank-side departure');const sidePose={eastM:bankSide[0],northM:bankSide[1],altitudeM:feetAt(...bankSide)+1.7,mode:'walk'};
 const sideOpening=findOpening(sidePose,g.perp,feetAt,p=>!insideWarren(g,p)&&headroom(p),shoulder,[g.entrance,g.exit]);
 assert(sideOpening,'The marked bank needs a way to open sky');go(sideOpening.eastM,sideOpening.northM,'bank-side exit');go(...g.bank,'returning below the roof');
 console.log('Clear lift column',g.habit,gap.eastM,gap.northM,Math.hypot(gap.eastM-below.eastM,gap.northM-below.northM));
 assert.deepEqual(surveyForestWalk({...state,time:9},o,globalThis,district).network,g);
 // Survey actual collision on both shoulders and the centre of every metre of tread.
 const walkTiles=G.neighbourhood(s),offsets=[-.9,0,.9];let checked=0;
 function vertical(x,z,y,direction,limit){
   const [east,north]=map.plane(x,z);let nearest=Infinity;
   for(const tile of walkTiles){const hit={},d=S.rayBVH([east,y,north],[0,direction,0],tile.bvh,Math.min(limit,nearest),hit);if(hit.normal)nearest=Math.min(nearest,d);}
   return nearest;
 }
 for(const r of g.paths)for(let k=1;k<r.nodes.length;k++){
   const a=r.nodes[k-1],b=r.nodes[k],dx=b[0]-a[0],dz=b[2]-a[2],length=Math.hypot(dx,dz),steps=Math.ceil(length);
   for(let j=0;j<steps;j++)for(const side of offsets){
     const t=(j+.5)/steps,x=a[0]+dx*t-dz/length*side,z=a[2]+dz*t+dx/length*side,h=a[1]+(b[1]-a[1])*t;
     const y=datum+.001*h+(1-Math.min(1,h/3))*(at(x,z)[1]-datum)+.00058,down=vertical(x,z,y,-1,.0013);
     assert(Number.isFinite(down),r.name+' lost a tread shoulder at '+[x,z]);
     assert(!Number.isFinite(vertical(x,z,y-down+.00032,1,.00208)),r.name+' has less than 2.4 m over the tread at '+[x,z,side]);checked++;
   }
 }
 console.log('Clear tread and headroom samples',g.habit,checked);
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
assert.notDeepEqual(habits[0],habits[1],'Local fork direction must change the architecture');
