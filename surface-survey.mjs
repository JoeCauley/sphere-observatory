import {locate} from './packs/infinite-industry/1.4.1/pod.js';
import {plant, DATUM_M} from './packs/infinite-industry/1.4.1/plant.js';
import {PALETTES} from './packs/infinite-industry/1.4.1/works.js';
import {createFacility, selection} from './packs/infinite-industry/1.4.1/facility.js';
import {terrain} from './packs/infinite-meadow/1.3.0/landscape.js';
import {surfaceNoise} from './packs/infinite-meadow/1.3.0/meadow-surface.js';
import {origin as mill} from './packs/infinite-industry/1.4.1/mill-site.js';
import './sphere-atlas.js';
import {districtFor} from './packs/border-transport/0.10.0/survey.mjs';
import {meadowStations,surveyVerge} from './geographic-flight.js';

const works = createFacility(selection());
const paving = [.35,.35,.308];
const roofs = new Map();
function envelopes(hex) {
  let row = roofs.get(hex.id);
  if (!row) {
    row = plant(hex).solids.filter(s => !s.fine && (s.k==='box' || s.k==='cyl' || s.k==='sph'));
    if (roofs.size >= 32) roofs.delete(roofs.keys().next().value);
    roofs.set(hex.id,row);
  }
  return row;
}
export function worksSurface(e,n) {
  const {district,pod,hex} = locate(e,n);
  let color=pod?PALETTES[pod.temperature].ground:paving, height=0, bearing=district.rot;
  if (hex?.waterWorks) {
    const [x,z]=works.toLocal(e,n);
    for (const part of works.solids) {
      const dx=x-part.x,dz=z-part.z;
      const inside=part.kind==='box'?Math.abs(dx)<=part.hx && Math.abs(dz)<=part.hz:Math.hypot(dx,dz)<=part.r;
      if (inside && part.top>height) {height=part.top;color=PALETTES.ambient.body;bearing=works.config.orientation*Math.PI/3;}
    }
  } else if (hex) {
    const [x,z]=hex.toLocal(e,n);
    for (const part of envelopes(hex)) {
      const dx=x-part.x,dz=z-part.z;
      if(part.k==='box'){
        const c=Math.cos(part.rot),s=Math.sin(part.rot),top=part.y+part.hy;
        if(top>height && Math.abs(dx*c+dz*s)<=part.hx && Math.abs(dz*c-dx*s)<=part.hz){
          height=top;color=part.c;bearing=hex.rot+part.rot;
        }
      } else {
        const radial=dx*dx+dz*dz;
        if(radial>part.r*part.r)continue;
        const top=part.k==='cyl'?part.y+part.h:part.y+Math.sqrt(part.r*part.r-radial);
        if(top>height){height=top;color=part.c;}
      }
    }
  }
  return {color,height:DATUM_M+height,bearing,owner:hex?.id??district.key};
}
export function meadowSurface(e,n) {
  const tone=.12*(surfaceNoise(e,n,256)-.5)+.16*(surfaceNoise(e,n,16)-.5)+.10*(surfaceNoise(e,n,4)-.5);
  const f=.15+.62/3+.25*.5;
  return {color:[.055+(.25-.055)*f,.12+(.33-.12)*f,.014+(.080-.014)*f].map(x=>x*(.94+tone)),height:terrain(e,n),owner:'infinite-meadow'};
}
export const tileWidth=128, tileSpanM=1024;
// Geographical material shares of a subpixel factory roof and its paving.
const farEnvelope=new Map();
function districtSurface(e,n){
  const {district,pod,hex}=locate(e,n);
  if(!hex || hex.waterWorks)return {color:pod?PALETTES[pod.temperature].ground:paving,height:DATUM_M};
  const palette=PALETTES[pod.temperature],key=[pod.temperature,hex.role,hex.scale].join('/');
  let envelope=farEnvelope.get(key);
  if(!envelope){
    let cover=0,height=0;
    const solids=envelopes(hex);
    for(const part of solids){
      const roofArea=part.k==='box'?4*part.hx*part.hz:Math.PI*part.r**2;
      cover+=roofArea;
      height=Math.max(height,part.k==='box'?part.y+part.hy:part.y+(part.h??part.r));
    }
    const roof=Math.min(.9,cover/(.8660254*district.hexM**2));
    envelope={color:palette.ground.map((v,i)=>v*(1-roof)+palette.body[i]*roof),height:DATUM_M+height};
    if(farEnvelope.size>=128)farEnvelope.clear();farEnvelope.set(key,envelope);
  }
  return envelope;
}
export const sites=[{id:'infinite-industry',center:mill,sample:worksSurface},{id:'infinite-meadow',center:[0,0],sample:meadowSurface},
  {id:'works-district',pack:'infinite-industry',center:mill,spanM:65536,sample:districtSurface},
  {id:'meadow-fields',pack:'infinite-meadow',center:[0,0],spanM:65536,sample:meadowSurface}];
// The close Meadow frontage tiles use the very roots, heights and planting
// beds drawn outside each commissioned doorway. Their chart is independent
// of the mill and of the distant Meadow arrival at the centre of the plot.
const fieldWorld='sphere-ed6a59ab491a9a08',fieldPlot='r10c0',radiusM=149597870700;
const district=districtFor(fieldWorld,fieldPlot,'r10c1',radiusM);
for(const row of meadowStations(district,globalThis.SphereAtlas.byId(fieldPlot))){
  if(![0,1].includes(row.site.bay))continue;
  const verge=surveyVerge(row,district,{plotId:fieldPlot},
    ll=>globalThis.SphereAtlas.plotAt(ll.latitude,ll.longitude)?.id===fieldPlot);
  if(!verge?.home)throw Error('The Meadow frontage has no surveyed roots');
  const center=[verge.home.eastM,verge.home.northM];
  const sample=(e,n)=>{
    const ground=meadowSurface(e,n);
    for(const tree of verge.trees){
      if(Math.hypot(e-tree.eastM,n-tree.northM)>tree.heightM*.28)continue;
      return {...ground,color:[.053,.115,.030],height:ground.height+tree.heightM};
    }
    for(const bed of verge.beds){
      if(Math.hypot(e-bed.eastM,n-bed.northM)>bed.spread*.6)continue;
      return {...ground,color:ground.color.map((v,i)=>v*.88+[.24,.19,.085][i]*.12)};
    }
    return ground;
  };
  sites.push({id:'bay-'+row.site.bay+'-meadow',pack:'infinite-meadow',spanM:768,center,sample,
    world:fieldWorld,plot:fieldPlot,station:row.site.address.key,roots:verge.trees.length});
}
// Four sub-samples retain the area of unresolved roof strips. RGB is linear albedo.
// The alpha channel records the highest sampled surface above the local datum.
export function bakeSite(site) {
  const rgba=new Uint8Array(tileWidth*tileWidth*4),mean=[0,0,0],step=(site.spanM??tileSpanM)/tileWidth;
  for(let y=0;y<tileWidth;y++)for(let x=0;x<tileWidth;x++){
    const color=[0,0,0];let h=0;
    for(const dx of [.25,.75])for(const dy of [.25,.75]){
      const sample=site.sample(site.center[0]+(x+dx-tileWidth/2)*step,site.center[1]+(y+dy-tileWidth/2)*step);
      for(let c=0;c<3;c++)color[c]+=sample.color[c]/4;
      h=Math.max(h,sample.height);
    }
    const offset=(y*tileWidth+x)*4;
    for(let c=0;c<3;c++){mean[c]+=color[c]/(tileWidth*tileWidth);rgba[offset+c]=Math.round(255*color[c]);}
    rgba[offset+3]=Math.min(255,Math.round(h));
  }
  return {rgba,mean};
}
