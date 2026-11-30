/* Revision 2 connected shell terrain. Revision 0/1 generators remain in
 * field-sites.js. Shared parent coordinates, geographic samples and ownership
 * are independent of the camera, heading and residency history. Units: km. */
(function(root){
'use strict';const M=root.SphereMath,W=root.SphereWorld,S=root.SphereSites,C=root.SphereCollection,A=root.SphereWorldAddress,T=root.SphereWorldTopology,G=root.SphereGeography;
if(typeof module!=='undefined'&&module.exports&&!root.SphereVioletForest)require('./packs/violet-labyrinth/1.0.0/forest.js');
if(typeof module!=='undefined'&&module.exports&&!root.SphereJungleSoil)require('./packs/super-jungle/1.0.0/grove-soil.js');
if(typeof module!=='undefined'&&module.exports&&!root.SphereCanopyDress)require('./packs/super-jungle/1.0.0/canopy-dress.js');
if(typeof module!=='undefined'&&module.exports&&!root.SphereCanopyGeometry)require('./packs/super-jungle/1.0.0/canopy-geometry.js');
if(typeof module!=='undefined'&&module.exports&&!root.SphereJungleStand)require('./packs/super-jungle/1.0.0/stand-geometry.js');
let forestAtlas=null;
function setForestAtlas(records,parameters,resolve){
 forestAtlas={records,parameters,resolve,byAnchor:new WeakMap(),byId:new Map()};
}
function localStand(s){
 if(s.jungleStand)return s.jungleStand;
 const atlas=forestAtlas,anchor=s.terrainAnchor||s.siteAnchor;
 if(!atlas||!anchor||!atlas.records.length||s.seed!==atlas.parameters.seed||s.radius!==atlas.parameters.radius)return null;
 if(!atlas.byAnchor.has(anchor)){
  const item=atlas.records.find(i=>M.length(M.sub(i.direction,anchor))*s.radius<20);
  if(item&&!atlas.byId.has(item.id))atlas.byId.set(item.id,atlas.resolve(item));
  atlas.byAnchor.set(anchor,item?atlas.byId.get(item.id):null);
 }
 return atlas.byAnchor.get(anchor);
}
const SIZE=1.024,FINE=64,COARSE=32,BUDGET=64*1048576,HYSTERESIS=1e-7,cache=new Map();let budget=BUDGET,bytes=0,active=null,buildMs=0,target=null,worker=null,pending=null,generation=0,waits=0,revision=0,rebase=null,rebaseReady=null,clock=0,cancelled=0,evictions=0;
const enabled=s=>s.siteRevision===2&&s.siteAnchor&&/^(biome|port)-/.test(s.siteId)&&(s.walkMode||M.length(M.sub(s.position,M.mul(s.terrainAnchor||s.siteAnchor,s.radius)))<S.localRange(s));
const protectedProvinceAt=(q,s)=>{if(!s?.provinceAnchor||!root.SphereWatershed?.enabled?.(s)||!root.SphereWatershed?.local)return false;const local=root.SphereWatershed.local(q,s),extent=(root.SphereWatershed.extentKm||640)/2;return Number.isFinite(local?.[0])&&Math.max(Math.abs(local[0]),Math.abs(local[1]))<extent;};
let apronSurvey=null;
function setApronSurvey(record,rules){
 if(!record){apronSurvey=null;return;}
 const primary=record.border??{transport:record.district},params=Object.entries(record.parameters);
 const surveys=new Map();
 for(const item of [primary,...(primary.districts??[])]){
  const d=item.transport,signature=JSON.stringify([d.origin,d.sites.map(site=>[site.x,site.widthM]),d.mineralFrontage]);
  surveys.set(d,{record:{district:d,parameters:record.parameters},rules,signature,params});
 }
 apronSurvey={primary,surveys,rules,params,anchors:new WeakMap()};
}
function apronAt(q,s){
 const {primary,surveys,rules}=apronSurvey;
 if(!primary.districts?.length)return surveys.get(primary.transport);
 const {lat,lon}=W.coordinates(q,s);
 return surveys.get(rules.borderAt(primary,lat,lon).transport);
}
function apronOffset(survey,q,s){
 const {lat,lon}=W.coordinates(q,s);
 return survey.rules.apronDistance(survey.record.district,lat,lon);
}
function plantingOffset(survey,q,s){
 const {lat,lon}=W.coordinates(q,s);
 return survey.rules.plantingDistance(survey.record.district,lat,lon);
}
function nearFrontage(q,s,margin){
 if(!apronSurvey || !apronSurvey.params.every(([k,v])=>(s[k]??null)===v))return false;
 const survey=apronAt(q,s);
 const {lat,lon}=W.coordinates(q,s),d=survey.record.district,rules=survey.rules;
 if(rules.apronDistance(d,lat,lon)<margin)return true;
 const p=rules.districtPoint(d,lat,lon);
 return rules.outsideDistrict(d,p.eastM,p.northM)<margin;
}
function localSurvey(s){
 const survey=apronSurvey,anchor=s.terrainAnchor||s.siteAnchor;
 if(!survey||!anchor||!survey.params.every(([k,v])=>(s[k]??null)===v))return null;
 if(!survey.anchors.has(anchor)){
  // Includes the walking rebase radius and the outer 16 km terrain tiles in both directions.
  survey.anchors.set(anchor,nearFrontage(anchor,s,64000)?apronAt(anchor,s):null);
 }
 return survey.anchors.get(anchor);
}
function nearApron(q,s,margin){
 return apronSurvey && apronSurvey.params.every(([k,v])=>(s[k]??null)===v) && apronOffset(apronAt(q,s),q,s)<margin;
}
function contentKey(s){
 const key=JSON.stringify([s.seed,s.radius,s.era,s.multipleWounds,s.shellThickness,s.terrainRevision,s.provinceRevision,s.provinceSeed,s.provinceAnchor,s.packAddress,s.layoutVersion,s.axisLat,s.axisLon,s.waistWidth,s.transitionKm]);
 const survey=localSurvey(s);
 const stand=localStand(s);
 return key+(survey?survey.signature:'')+(stand?'/'+stand.id:'');
}
function renderKey(s){return JSON.stringify([s.terrainAnchor||s.siteAnchor,contentKey(s)]);}
function frame(s){const anchor=s.terrainAnchor||s.siteAnchor,basis=S.shellFrame(anchor);return new S.Mesh(M.mul(anchor,s.radius),basis,'Connected terrain');}
function addressAt(s,f,x,z){
 const q=M.norm(f.world([x,0,z])),level=A?.MAX_LEVEL||30;
 if(!A?.shell)return {cellId:`legacy:${q.map(v=>v.toPrecision(16)).join(',')}`,address:null};
 const address=A.shell({worldSeed:s.seed??0,geographyRevision:s.geographyRevision??(s.provinceRevision||1),terrainRevision:s.terrainRevision??2,artRevision:s.artRevision??1,assetRevision:s.assetRevision??1,heroRevision:s.heroRevision??null,direction:q,level});
 const cell=T?.cellAt(q,level),cellId=cell?T.cellKey(cell):A.gridKey(address);
 return {cellId,address};
}
function geographicCell(s,f,loX,loZ,spanX,spanZ){
 const center=addressAt(s,f,loX+spanX*.5,loZ+spanZ*.5),corners=[addressAt(s,f,loX,loZ),addressAt(s,f,loX+spanX,loZ),addressAt(s,f,loX,loZ+spanZ),addressAt(s,f,loX+spanX,loZ+spanZ)].map(v=>v.cellId).sort();
 return {cellId:center.cellId,address:center.address,corners};
}
function jobGeometry(s,cx,cz,cells,centre){
 const loX=(cells===COARSE&&cx===centre[0]-2?(centre[0]-1)*SIZE-16:cx*SIZE),loZ=(cells===COARSE&&cz===centre[1]-2?(centre[1]-1)*SIZE-16:cz*SIZE),spanX=cells===COARSE&&Math.abs(cx-centre[0])===2?16:SIZE,spanZ=cells===COARSE&&Math.abs(cz-centre[1])===2?16:SIZE;
 return {loX,loZ,spanX,spanZ,geography:geographicCell(s,frame(s),loX,loZ,spanX,spanZ)};
}
function cacheKey(s,job){return JSON.stringify(['ib030',contentKey(s),job.geography.cellId,job.cells]);}
function cacheUsable(k,render){const entry=cache.get(k);if(!entry||entry.renderKey!==render)return false;entry.lastUsed=++clock;entry.supportPriority=Math.max(entry.supportPriority,entry.basePriority);return true;}
function geographic(q,s){const shared=G?.query(q,{state:s,representation:'walking'});if(shared)return shared.elevationKm;
 const world=M.mul(q,s.radius),n=(scale,seed)=>{const p=world.map(v=>v*scale);return (S.noise(p[0],p[1],seed)+S.noise(p[1],p[2],seed+91)+S.noise(p[2],p[0],seed+173))/3;},region=W.sample(q,s);
 const extra=id=>id===2?.012*n(.14,s.seed+21):id===3?.016*n(.4,s.seed+27):0,relief=.002+n(.45,s.seed)*.008+n(2.5,s.seed+5)*.0002+extra(region.a)*(1-region.blend)+extra(region.b)*region.blend;
 // The preserved province reaches the analytic shell at its 320 km border.
 // Start new relief smoothly outside it; keep its original heights untouched.
 const province=root.SphereWatershed;
 if(province?.enabled(s)){const [x,z]=province.local(q,s);return relief*W.smooth(320,322,Math.max(Math.abs(x),Math.abs(z)));}
 return relief;
}
function height(s,f,x,z,survey=localSurvey(s)){
 const q=M.norm(f.world([x,0,z])),curvature=(x*x+z*z)/(s.radius+Math.sqrt(Math.max(0,s.radius*s.radius-x*x-z*z)));
 const weight=survey?W.smooth(0,survey.rules.apronBlendM,
   Math.min(apronOffset(survey,q,s),plantingOffset(survey,q,s))):1;
 const stand=localStand(s),base=curvature+(weight?weight*geographic(q,s):0);
 if(!stand?.network)return base;
 const at=root.SphereCanopyGeometry.projection(f,s,stand).inverse(x,z);
 const relief=root.SphereJungleSoil.relief(stand,...at);
 if(!relief)return base;
 const shoulder=survey?W.smooth(2,24,plantingOffset(survey,q,s)):1;
 return base+relief*shoulder*.001;
}
function owner(x,z){return [Math.floor(x/SIZE),Math.floor(z/SIZE)];}
function bounds(s){const f=frame(s),p=f.local(s.position);
 // AU-sized world coordinates lose a few micrometres when transformed back
 // into the ground frame. At a tile boundary that used to alternate two
 // reservations, cancelling the worker's entire queue on successive frames.
 // Stabilize only the residency centre (within 0.1 mm); terrain ownership,
 // uploaded vertices, collision and geographic addresses remain exact.
 const centre=v=>{const q=v/SIZE,n=Math.round(q);return Math.abs(q-n)<HYSTERESIS?n:Math.floor(q);};
 return {x:centre(p[0]),z:centre(p[2]),f};}
function build(s,cx,cz,cells=FINE,centre=[cx,cz],identity=null){const f=frame(s),geometry=jobGeometry(s,cx,cz,cells,centre),geography=identity?.geography||geometry.geography,meshKey=identity?.key||cacheKey(s,{geography,cells}),mesh=new S.Mesh(f.origin,f.basis,'Connected terrain Ã‚Â· '+cx+','+cz),{loX,loZ,spanX,spanZ}=geometry,step=spanX/cells,stepZ=spanZ/cells;
 // The authored province already supplies connected land, water and gardens.
 // Its residency cells carry support ownership, never duplicate that mesh or
 // resample every river segment to generate a second invisible height field.
 if([[loX,loZ],[loX+spanX,loZ],[loX,loZ+spanZ],[loX+spanX,loZ+spanZ]].every(([x,z])=>protectedProvinceAt(M.norm(f.world([x,0,z])),s))){mesh.finish();mesh.bvh=S.packBVH([]);delete mesh.triangles;mesh.ground={bounds:[loX,loZ,loX+spanX,loZ+spanZ],top:10,floor:S.packBVH([]),props:[],province:true};mesh.chunk={x:cx,z:cz,cells,revision:2,cellId:geography.cellId,key:meshKey,renderKey:renderKey(s)};return mesh;}
 mesh.ground={bounds:[loX,loZ,loX+spanX,loZ+spanZ],top:10};const clip=S.woundGround(mesh,s);
 // A wholly missing section has neither triangles nor support. Do not sample
 // thousands of elevations/normals and props only to discard all of them.
 if(clip?.empty){mesh.finish();mesh.bvh=S.packBVH([]);delete mesh.triangles;mesh.ground.floor=mesh.bvh;mesh.ground.props=[];mesh.chunk={x:cx,z:cz,cells,revision:2,cellId:geography.cellId,key:meshKey,renderKey:renderKey(s)};return mesh;}
 const survey=localSurvey(s);
 const points=new Map(),sample=(x,z)=>{x=Math.round(x*1e9)/1e9;z=Math.round(z*1e9)/1e9;const id=x+','+z;if(!points.has(id)){const h=height(s,f,x,z,survey),radial=(x*x+z*z)/(2*s.radius),r=Math.max(Math.abs(x-(centre[0]+.5)*SIZE),Math.abs(z-(centre[1]+.5)*SIZE)),fade=cells===COARSE?1-W.smooth(1.5*SIZE,1.5*SIZE+16,r):1;points.set(id,[x,radial+(h-radial)*fade,z]);}return points.get(id);};
 const triangle=(a,b,c)=>{const q=M.norm(f.world(M.mul(M.add(M.add(a,b),c),1/3)));if(root.SphereWatershed?.sample(q,s))return;const id=G?.query(q,{state:s,representation:'walking'}).biome??W.sample(q,s).biome;let material=id,tint=[1,1,1];
  let transition=false;
  if(id===1&&groveChart){
   const [x,z]=groveChart.inverse((a[0]+b[0]+c[0])/3,(a[2]+b[2]+c[2])/3),distance=root.SphereJungleSoil.corridor(grove,x,z);
   const reach=Math.max(step,stepZ)*1500,shoulder=survey?plantingOffset(survey,q,s):Infinity;
   if(distance<205+reach&&shoulder>-(28+reach)){
    const [u,v]=root.SphereJungleSoil.poolCoordinates(grove.network,x,z),wet=Math.exp(-(u*u+v*v)/95);
    // Blue carries the mix with geographic cover. Colour is restored before shading.
    material=-19;tint=[.132-.062*wet,.093-.022*wet,0];transition=distance>125-reach||shoulder<28+reach;
   }
  }
  const start=mesh.data.length;
  if(clip)clip.triangle(a,b,c,material,tint);else mesh.tri(a,b,c,tint,material);
  if(transition)for(let k=start;k<mesh.data.length;k+=11){
   if(mesh.data[k+9]!==-19)continue;
   const p=[mesh.data[k],mesh.data[k+1],mesh.data[k+2]],[x,z]=groveChart.inverse(p[0],p[2]);
   const fade=W.smooth(125,205,root.SphereJungleSoil.corridor(grove,x,z)),road=survey?1-W.smooth(2,28,plantingOffset(survey,M.norm(f.world(p)),s)):0;
   mesh.data[k+8]=Math.max(fade,road);
  }
 };
 const grove=localStand(s),groveChart=grove?.network?root.SphereCanopyGeometry.projection(f,s,grove):null;
 const levels=new Map();
 const subdivision=(i,j)=>{
   const key=(i+1)+(j+1)*(cells+2);
   if(!levels.has(key))levels.set(key,root.SphereJungleSoil.resolution(grove,...groveChart.inverse(loX+(i+.5)*step,loZ+(j+.5)*stepZ)));
   return levels.get(key);
 };
 // Keep ranges into the rendered soil vertices. A vertical collision ray may hit a crown first.
 const soilOffsets=groveChart&&cells===FINE?new Uint32Array(cells*cells+1):null;
 for(let j=0;j<cells;j++)for(let i=0;i<cells;i++){const x=loX+i*step,z=loZ+j*stepZ;
  if(soilOffsets)soilOffsets[j*cells+i]=mesh.data.length/11;
  if(soilOffsets){
   const n=subdivision(i,j),edges=[[i,j-1],[i+1,j],[i,j+1],[i-1,j]].map(([a,b])=>Math.max(n,subdivision(a,b)));
   if(n>1||edges.some(k=>k>1)){root.SphereJungleSoil.refine(x,z,step,n,edges,sample,triangle);continue;}
  }
  const a=sample(x,z),b=sample(x+step,z),c=sample(x+step,z+stepZ),d=sample(x,z+stepZ);
  if(cells===COARSE&&(i===0||j===0||i===cells-1||j===cells-1)){
   // Coarse borders consume the same 16 m samples as their fine neighbour.
   const ring=[a,...(j===0?[sample(x+step/2,z)]:[]),b,...(i===cells-1?[sample(x+step,z+stepZ/2)]:[]),c,...(j===cells-1?[sample(x+step/2,z+stepZ)]:[]),d,...(i===0?[sample(x,z+stepZ/2)]:[])],middle=sample(x+step/2,z+stepZ/2);for(let k=0;k<ring.length;k++)triangle(middle,ring[(k+1)%ring.length],ring[k]);
  }else {triangle(a,c,b);triangle(a,d,c);}
 }
 if(soilOffsets){soilOffsets[cells*cells]=mesh.data.length/11;mesh.ground.soilOffsets=soilOffsets;}
 const floorTriangles=mesh.triangles.slice();if(clip){mesh.ground.rim=clip.finish();mesh.ground.solid=p=>clip.margin(p)>=0;}
 // Shared geographic normals; neither the LOD nor the owning chunk changes
 // lighting at a join. Geometry and collision still use the same triangles.
 for(let i=0;i<mesh.data.length;i+=11){const x=mesh.data[i],z=mesh.data[i+2],e=.001,n=M.norm([-(sample(x+e,z)[1]-sample(x-e,z)[1])/(2*e),1,-(sample(x,z+e)[1]-sample(x,z-e)[1])/(2*e)]);for(let k=0;k<3;k++)mesh.data[i+3+k]=n[k];
  if(mesh.data[i+9]===-19){
    const [east,north]=groveChart.inverse(x,z),distance=root.SphereJungleSoil.corridor(grove,east,north);
    const blend=Math.min(1,Math.max(0,(distance-88)/86));mesh.data[i+8]=blend*blend*(3-2*blend);
  }
 }
 // Sparse props belong to fixed 128 m cells. A footprint crossing void is
 // rejected before it is emitted. No landing-centred clearing or random stream.
 const props=[];
 if(cells===FINE){
  // A fixed 3-D lattice gives each object one geographic owner even across
  // chart changes, poles, longitude wrap and a differently anchored revisit.
  const corners=[[loX,0,loZ],[loX+spanX,0,loZ],[loX,0,loZ+spanZ],[loX+spanX,0,loZ+spanZ]].map(p=>M.mul(M.norm(f.world(p)),s.radius)),pitch=.128,min=[0,1,2].map(i=>Math.floor(Math.min(...corners.map(p=>p[i]))/pitch)-1),max=[0,1,2].map(i=>Math.floor(Math.max(...corners.map(p=>p[i]))/pitch)+1),floor=S.packBVH(floorTriangles);
  const forest=root.SphereVioletForest;
  const centerQ=M.norm(f.world([loX+spanX*.5,0,loZ+spanZ*.5]));
  const centerBiome=G?.query(centerQ,{state:s,representation:'walking'}).biome??W.sample(centerQ,s).biome;
  const violet=forest&&centerBiome===9;
  const grove=violet?forest.referenceGrove(s):null;
  const nearGrove=grove && M.length(M.sub(centerQ,grove.anchor))*s.radius<3.5;
  const inReference=q=>{
    if(!nearGrove)return false;
    const offset=M.sub(M.mul(q,s.radius),grove.origin);
    return Math.max(Math.abs(M.dot(offset,grove.basis[0])),Math.abs(M.dot(offset,grove.basis[2])))<1.10;
  };
  function plant(q,spire){
    if(survey&&plantingOffset(survey,q,s)<=spire.radius*1000)return;
    const here=f.local(M.mul(q,s.radius)),x=here[0],z=here[2],r=spire.radius;
    if(x<loX||x>=loX+spanX||z<loZ||z>=loZ+spanZ||C.missing(q,s))return;
    if(clip && [[-r,-r],[r,-r],[-r,r],[r,r]].some(([dx,dz])=>clip.margin([x+dx,0,z+dz])<0))return;
    const hit={},dist=S.rayBVH([x,10,z],[0,-1,0],floor,Infinity,hit);
    if(!hit.normal)return;
    const axes=S.shellFrame(q).map(axis=>f.basis.map(b=>M.dot(axis,b)));
    forest.emit(mesh,[x,10-dist,z],axes,spire);
    props.push(spire.id);
  }
  if(violet)forest.emitFork(mesh,f,s,floor,[loX,loZ,loX+spanX,loZ+spanZ],props);
  if(nearGrove)for(const spire of grove.spires)plant(spire.q,spire);
  for(let iz=min[2];iz<=max[2];iz++)for(let iy=min[1];iy<=max[1];iy++)for(let ix=min[0];ix<=max[0];ix++){
   const density=S.noise(ix,iy,s.seed+iz);
   if(!violet && centerBiome!==1 && density>.28)continue;
   const world=[(ix+.5)*pitch,(iy+.5)*pitch,(iz+.5)*pitch];if(Math.abs(M.length(world)-s.radius)>.055)continue;
   const q=M.norm(world),local=f.local(M.mul(q,s.radius)),x=local[0],z=local[2],province=root.SphereWatershed?.sample(q,s);if(x<loX||x>=loX+spanX||z<loZ||z>=loZ+spanZ||protectedProvinceAt(q,s)||province?.water?.river||province?.water?.basin||province?.route||C.missing(q,s))continue;
   if(survey&&plantingOffset(survey,q,s)<=3)continue;
   const ecology=root.SphereMeadowEcology?.active?.(s)?root.SphereMeadowEcology.query(q,s):null;if(ecology?.treeSuppressed)continue;
   const id=G?.query(q,{state:s,representation:'walking'}).biome??W.sample(q,s).biome;
   if(id===9&&forest){
     if(inReference(q))continue;
     const seam=forest.cover(q,s);
     if(seam<.04 || density>Math.min(.94,seam*2.7))continue;
     const variation=S.noise(iz,ix,s.seed+iy+17);
     plant(q,{id:['violet',s.seed,ix,iy,iz].join('/'),radius:.004+.011*variation,
       height:.021+.091*S.noise(iy,iz,s.seed+ix+97),rotation:density*Math.PI,variation:.7+.5*variation});
     continue;
   }
   if(density>(id===1 ? .64 : .28))continue;
   const variation=S.noise(ix,iz,s.seed+iy),jungle=id===1;
   const r=jungle ? .013+.012*variation : .0025,h=jungle ? .025+.031*density : .003+variation*.004,hit={},distance=S.rayBVH([x,10,z],[0,-1,0],floor,Infinity,hit);if(!hit.normal)continue;
   const crown=id===6?r*1.72:r;
   if(id===6&&survey&&plantingOffset(survey,q,s)<=crown*1000)continue;
   if(clip&&[[x-crown,0,z-crown],[x+crown,0,z-crown],[x-crown,0,z+crown],[x+crown,0,z+crown]].some(p=>clip.margin(p)<0))continue;
   props.push([s.seed,ix,iy,iz].join(':'));
   // Object axes belong to its geographic point, not to the current chart.
   const axes=S.shellFrame(q).map(axis=>f.basis.map(b=>M.dot(axis,b))),base=[x,10-distance,z],vertex=(angle,radius,y)=>M.add(base,M.add(M.mul(axes[1],y),M.add(M.mul(axes[0],Math.cos(angle)*radius),M.mul(axes[2],Math.sin(angle)*radius))));
   if(jungle){
    // Crown lobes have lit mantles, hanging skirts and open space between limbs.
    // Their anchor and radius are the same survey used by the approach and the walker.
    const phase=variation*2*Math.PI, fractions=[.60,.75,.90];
    for(let k=0;k<3;k++){
     const bearing=phase+k*2.40,reach=k===2?r*.16:r*(.60+.14*k);
     const center=vertex(bearing,reach,h*fractions[k]);
     const crownRadius=r*(.63+.28*S.noise(ix+k,iz,s.seed+iy+49));
     const point=(angle,spread,rise)=>M.add(center,M.sub(vertex(angle,crownRadius*spread,rise),base));
     const tint=.82+.26*S.noise(iy+k,ix,s.seed+iz);
     const mantle=[(.072+.017*k)*tint,(.198+.028*k)*tint,.073*tint];
     const skirt=[.045*tint,.121*tint,.061*tint],limb=[.23,.17,.10];
     const fork=vertex(bearing,r*.075,h*(fractions[k]-.24));
     const spread=.068*r, tip=point(bearing,.48,.01*h);
     const branch=sgn=>vertex(bearing+sgn*.42,r*.16,h*(fractions[k]-.23)+sgn*spread);
     mesh.tri(fork,branch(-1),tip,limb,-16);mesh.tri(branch(1),fork,tip,limb,-16);mesh.tri(branch(-1),branch(1),tip,limb,-16);
     const crownTop=point(bearing,.16,.143*h);
     const lower=point(bearing+Math.PI,.14,-.104*h);
     const rim=[],shoulder=[];
     for(let side=0;side<8;side++){
      const angle=bearing+side*Math.PI/4,clump=S.noise(ix+side+k*13,iz,s.seed+iy+28);
      const spread=side%2?.72+.17*clump:.96+.12*clump;
      rim.push(point(angle,spread,-h*(.014+.045*clump)));
      shoulder.push(point(angle,spread*.80,h*(.043+.047*clump)));
     }
     for(let side=0;side<8;side++){
      const next=(side+1)%8;
      mesh.tri(lower,rim[side],rim[next],skirt,-17);
      mesh.quad(rim[next],rim[side],shoulder[side],shoulder[next],mantle,-17);
      mesh.tri(shoulder[next],shoulder[side],crownTop,mantle,-17);
     }
    }
    // Fans of young broadleaves catch the light below the canopy. Their anchors
    // use the parent tree's geographic axes, so turning the camera cannot reseed a clump.
    for(let k=0;k<2;k++){
     const turn=phase+2.94*k+1.13,reach=r*(.68+.36*S.noise(ix+k,iz,s.seed+iy+71));
     const stem=vertex(turn,reach,0),sq=M.norm(f.world(stem));
     if((survey&&plantingOffset(survey,sq,s)<3.5) || (clip&&clip.margin(stem)<.0035))continue;
     const groundHit={},t=S.rayBVH([stem[0],10,stem[2]],[0,-1,0],floor,Infinity,groundHit);
     // The deterministic relief also supplies the neighbouring tile when the parent
     // tree owns a fan just across a mesh boundary.
     stem[1]=groundHit.normal?10-t:height(s,f,stem[0],stem[2],survey);
     const scale=.0018+.0016*S.noise(iy+k,iz,s.seed+ix+31);
     const firstSoft=mesh.triangles.length;
     for(let blade=0;blade<6;blade++){
      const angle=phase+blade*2.40,span=scale*(.7+.22*(blade%3));
      const at=(a,reach,rise)=>M.add(stem,M.sub(vertex(a,reach,rise),base));
      const mid=at(angle,span*.54,scale*.96),tip=at(angle,span,scale*(.55+.13*(blade%3)));
      const left=at(angle-.20,span*.6,scale*.77),right=at(angle+.20,span*.6,scale*.77);
      mesh.quad(stem,left,tip,mid,[.094,.29,.093],-17);
      mesh.quad(stem,mid,tip,right,[.063,.205,.078],-17);
     }
     // Flexible fronds contribute colour and silhouettes; the ground and woody
     // buttress continue to supply the walker's collision triangles.
     mesh.triangles.length=firstSoft;
    }
    // A bromeliad rosette attaches to the shaded side of a mature buttress.
    // Each folded blade is opaque. Seven blades add no alpha sorting or texture upload.
    if(h>.036){
     const host=vertex(phase+.46,r*.14,h*.12);
     for(let k=0;k<7;k++){
      const a=phase+k*2.40,len=r*(.09+.065*(k%3)),lift=h*(.035+.016*(k%3));
      const blade=(angle,spread,y)=>M.add(host,M.sub(vertex(angle,spread,y),base));
      const left=blade(a-.22,len*.57,lift*.8),right=blade(a+.22,len*.57,lift*.8);
      const spine=blade(a,len*.53,lift),tip=blade(a,len,lift*.65);
      mesh.tri(host,left,spine,[.070,.21,.095],-17);mesh.tri(spine,left,tip,[.092,.29,.105],-17);
      mesh.tri(host,spine,right,[.095,.27,.092],-17);mesh.tri(spine,tip,right,[.15,.34,.105],-17);
     }
    }
    for(let side=0;side<5;side++){
     const a=phase+side*2*Math.PI/5,b=a+2*Math.PI/5;
     const mid=(a+b)/2,grain=.86+.25*S.noise(ix+side,iz,s.seed+iy+13);
     const bark=[.34*grain,.23*grain,.14*grain],fold=[.27*grain,.19*grain,.12*grain];
     const foot=(angle,spread)=>{
      const point=vertex(angle,spread,0),contact={},dist=S.rayBVH([point[0],10,point[2]],[0,-1,0],floor,Infinity,contact);
      if(contact.normal)point[1]=10-dist-.00002;return point;
     };
     const left=vertex(a,r*.13,0),right=vertex(b,r*.13,0),rib=vertex(mid,r*.146,h*.30);
     const topA=vertex(a,r*.065,h*.92),topB=vertex(b,r*.065,h*.92);
     mesh.tri(left,right,rib,bark,-16);mesh.tri(rib,right,topB,fold,-16);
     mesh.tri(rib,topB,topA,bark,-16);mesh.tri(left,rib,topA,fold,-16);
     // Each buttress is a solid fold tapering into surveyed ground. Its
     // two ridges share the trunk and the same BVH used by the walker.
     const baseA=foot(mid-.32,r*.20),baseB=foot(mid+.32,r*.20),tip=foot(mid+.08,r*.36);
     const spine=vertex(mid+.03,r*.244,h*.092);
     mesh.tri(rib,baseA,spine,fold,-16);mesh.tri(rib,spine,baseB,bark,-16);
     mesh.tri(spine,baseA,tip,[.29*grain,.25*grain,.14*grain],-16);mesh.tri(spine,tip,baseB,fold,-16);
    }
    continue;
   }
   if(id===6){
    // Weathered snag and reed heads share the native marsh cell's persistent address.
    const phase=variation*6.283185,top=h*2.15;
    const limb=(start,end,baseRadius,tipRadius)=>{
     const rim=(center,angle,width)=>M.add(center,M.sub(vertex(angle,width,0),base));
     for(let k=0;k<5;k++){
      const a=phase+k*2*Math.PI/5,b=a+2*Math.PI/5;
      const wood=k%2?[.28,.16,.087]:[.35,.22,.125];
      mesh.quad(rim(start,a,baseRadius),rim(start,b,baseRadius),rim(end,b,tipRadius),rim(end,a,tipRadius),wood,-16);
     }
    };
    const fork=vertex(phase,r*.38,top*.55);
    limb(base,fork,r*.75,r*.35);
    limb(fork,vertex(phase+.2,r*1.35,top),r*.35,r*.09);
    limb(fork,vertex(phase+2.8,r*1.65,top*.82),r*.29,r*.065);
    const solidEnd=mesh.triangles.length;
    for(let k=0;k<7;k++){
     const a=phase+k*2.4,foot=vertex(a,r*.68,0),tip=vertex(a+.17,r*1.62,h*(.48+.09*(k%3)));
     mesh.tri(foot,vertex(a-.2,r*1.12,h*.37),tip,[.30,.25,.10],-17);
     mesh.tri(foot,tip,vertex(a+.23,r*1.08,h*.32),[.34,.31,.12],-17);
    }
    mesh.triangles.length=solidEnd;
    continue;
   }
   for(let side=0;side<5;side++){const a=side*2*Math.PI/5,b=(side+1)*2*Math.PI/5;mesh.quad(vertex(a,r,0),vertex(b,r,0),vertex(b,r*.25,h),vertex(a,r*.25,h),W.palette[id]);}
  }
 }

 const stand=localStand(s);
 if(stand)root.SphereJungleStand.emit(mesh,f,s,stand,[loX,loZ,loX+spanX,loZ+spanZ],cells===FINE,
   (x,z)=>height(s,f,x,z,survey),props);
 mesh.finish({deferBVH:true});mesh.bvh=S.packBVH(mesh.triangles);delete mesh.triangles;mesh.ground.floor=mesh.bvh;if(mesh.ground.rim)delete mesh.ground.rim.floor;delete mesh.ground.solid;mesh.ground.props=props;mesh.chunk={x:cx,z:cz,cells,revision:2,cellId:geography.cellId,key:meshKey,renderKey:renderKey(s)};mesh.ground.rim&&(mesh.ground.rim.key=meshKey);return mesh;
}
function sizeOf(mesh){const tree=t=>t?.packedTriangles?t.packedTriangles.byteLength+t.nodes.byteLength:0,wall=mesh.ground.rim?.wall;return mesh.vertices.byteLength+(mesh.ground.soilOffsets?.byteLength||0)+tree(mesh.bvh)+(mesh.ground.floor===mesh.bvh?0:tree(mesh.ground.floor))+(wall?wall.vertices.byteLength+tree(wall.bvh):0);}
function trim(extra=0){
 if(bytes+extra<=budget)return;
 const protectedKeys=new Set([...(active?.wanted||[]),...(target?.wanted||[]),...(rebaseReady?.wanted||[])]),candidates=[...cache].filter(([k])=>!protectedKeys.has(k)).sort((a,b)=>a[1].supportPriority-b[1].supportPriority||a[1].lastUsed-b[1].lastUsed);
 for(const [k,entry]of candidates){if(bytes+extra<=budget)break;bytes-=entry.size;cache.delete(k);evictions++;}
}
function retain(k,mesh,meta={}){
 const size=sizeOf(mesh),old=cache.get(k);if(old){bytes-=old.size;cache.delete(k);}
 trim(size);if(bytes+size>budget)throw Error('Connected ground reservation exceeded');
 const basePriority=meta.basePriority??(mesh.chunk?.cells===FINE?100:25);cache.set(k,{mesh,size,renderKey:meta.renderKey??mesh.chunk?.renderKey,basePriority,supportPriority:meta.supportPriority??basePriority,lastUsed:++clock});bytes+=size;return mesh;
}
function cancelPending(s,notify=true){if(!target&&!pending)return;target=null;pending=null;generation++;cancelled++;if(notify)worker?.postMessage({generation,state:s,jobs:[]});}
function request(s,{releaseDeparture=false}={}){
 if(!enabled(s))return;
 const b=bounds(s),id=renderKey(s),signature=id+':'+b.x+':'+b.z;
 if(rebase&&(!s.walkMode||releaseDeparture)){rebase=null;rebaseReady=null;}
 if(rebase&&id===rebase.from)return;
 if(active?.signature===signature){cancelPending(s);return;}
 // A parked camera retains its complete image. Its tiles can be evicted as
 // the new camera fills its reservation, including within the same chart.
 if(releaseDeparture)active=null;
 if(target?.signature===signature)return;
 if(!s.walkMode&&(active?.id!==id||Math.max(Math.abs((active?.b.x||0)-b.x),Math.abs((active?.b.z||0)-b.z))>3))active=null;
 if(target||pending)cancelPending(s,false);
 const wanted=new Set(),jobs=[];for(let z=b.z-2;z<=b.z+2;z++)for(let x=b.x-2;x<=b.x+2;x++){
  const cells=Math.max(Math.abs(x-b.x),Math.abs(z-b.z))<=1?FINE:COARSE,geometry=jobGeometry(s,x,z,cells,[b.x,b.z]),geography=geometry.geography,job={x,z,cells,centre:[b.x,b.z],geography,cellId:geography.cellId,address:geography.address,basePriority:cells===FINE?100:25};job.key=cacheKey(s,job);wanted.add(job.key);if(!cacheUsable(job.key,id))jobs.push(job);
 }
 target={signature,id,wanted,b};generation++;pending=null;
 if(typeof Worker==='undefined'){for(const job of jobs)retain(job.key,build(s,job.x,job.z,job.cells,job.centre,job),job);promote();return;}
 if(!worker){worker=new Worker('ground-worker.js');worker.onmessage=({data})=>{if(data.generation!==generation)return;if(data.error){target.error=data.error;return;}trim(sizeOf(data.mesh));if(bytes+sizeOf(data.mesh)>budget){target.error='Connected ground reservation exceeded';return;}pending=data;};worker.onerror=e=>{if(target)target.error=e.message;};}
 const basis=frame(s),walk=frame(s).local(M.add(s.position,M.mul(s.forward||basis.basis[0],.01))),dx=M.length([walk[0]-b.x,walk[2]-b.z])?M.norm([walk[0]-b.x,walk[2]-b.z]):[1,0];
 jobs.sort((a,c)=>{const sa=Math.hypot(a.x-b.x,a.z-b.z)-.7*((a.x-b.x)*dx[0]+(a.z-b.z)*dx[1]),sc=Math.hypot(c.x-b.x,c.z-b.z)-.7*((c.x-b.x)*dx[0]+(c.z-b.z)*dx[1]);return sa-sc;});
 worker.postMessage({generation,state:{...s,jungleStand:localStand(s)},jobs,apron:localSurvey(s)?.record});promote();
}
function promote(){if(target&&[...target.wanted].every(k=>cacheUsable(k,target.id))){const result={...target,groups:[...target.wanted].map(k=>cache.get(k).mesh)};if(rebase&&target.id===rebase.to)rebaseReady=result;else active=result;target=null;revision++;}}
function rebaseWalking(s){if(!enabled(s)||!s.walkMode)return;
 if(rebaseReady&&renderKey(s)===rebase.from){s.terrainAnchor=rebase.anchor;s.walkPosition=frame(s).local(s.position);active=rebaseReady;rebaseReady=null;rebase=null;revision++;return;}
 if(rebase||Math.max(Math.abs(s.walkPosition[0]),Math.abs(s.walkPosition[2]))<7)return;
 const anchor=M.norm(s.position),next={...s,terrainAnchor:anchor};rebase={from:renderKey(s),to:renderKey(next),anchor};request(next);
}
function pump(upload){if(!pending)return;const packet=pending;if(packet.generation!==generation){pending=null;return;}const mesh=packet.hydrated||(packet.hydrated=Object.assign(Object.create(S.Mesh.prototype),packet.mesh));if(mesh.ground.rim?.wall&&!mesh.ground.rim.wall.world)Object.setPrototypeOf(mesh.ground.rim.wall,S.Mesh.prototype);
 if(!upload(mesh))return;if(mesh.ground.rim?.wall&&!upload(mesh.ground.rim.wall))return;retain(packet.key,mesh,{renderKey:mesh.chunk?.renderKey,basePriority:packet.basePriority??(mesh.chunk?.cells===FINE?100:25)});buildMs=packet.buildMs;pending=null;promote();worker.postMessage({generation,next:true});
}
function neighbourhood(s){if(!enabled(s))return [];request(s);if(target?.error)throw Error(target.error);return active?.id===renderKey(s)?active.groups:[];
}
function rimCut(s){const groups=neighbourhood(s),rims=groups.map(m=>m.ground.rim).filter(Boolean);if(!rims.length)return null;const index=rims[0].index,intervals=rims.flatMap(r=>r.cuts).sort((a,b)=>a[0]-b[0]),cuts=[];
 for(const [a,b]of intervals){if(cuts.length&&a<=cuts.at(-1)[1]+1e-12)cuts.at(-1)[1]=Math.max(cuts.at(-1)[1],b);else cuts.push([a,b]);}
 const ends=[];for(const t of cuts.flat()){if(t===0||t===Math.PI*2)continue;let nearest=null;for(const rim of rims)for(const end of rim.ends)if(!nearest||Math.abs(end.t-t)<Math.abs(nearest.t-t))nearest=end;if(nearest)ends.push(nearest);}
 return {key:active.signature,index,cuts,ends,origin:groups[0].origin,basis:groups[0].basis};
}
function geometry(s){const groups=neighbourhood(s);return groups.flatMap(m=>m.ground.rim?[m,m.ground.rim.wall]:m.count?[m]:[]);}
function plantingSurface(s){
 const groups=neighbourhood(s).filter(tile=>tile.ground.soilOffsets);
 if(!groups.length)return null;
 return (x,z)=>{
  const mesh=groups.find(tile=>{const b=tile.ground.bounds;return x>=b[0]&&x<b[2]&&z>=b[1]&&z<b[3];});
  if(!mesh)return null;
  const {bounds,soilOffsets}=mesh.ground,n=mesh.chunk.cells;
  const i=Math.floor((x-bounds[0])*n/(bounds[2]-bounds[0])),j=Math.floor((z-bounds[1])*n/(bounds[3]-bounds[1])),cell=Math.min(n-1,j)*n+Math.min(n-1,i);
  const v=mesh.vertices;
  for(let k=soilOffsets[cell]*11;k<soilOffsets[cell+1]*11;k+=33){
   const ax=v[k],az=v[k+2],bx=v[k+11]-ax,bz=v[k+13]-az,cx=v[k+22]-ax,cz=v[k+24]-az,det=bx*cz-bz*cx;
   if(Math.abs(det)<1e-15)continue;
   const u=((x-ax)*cz-(z-az)*cx)/det,w=(bx*(z-az)-bz*(x-ax))/det;
   if(u>=-1e-5&&w>=-1e-5&&u+w<=1.00001)return v[k+1]+u*(v[k+12]-v[k+1])+w*(v[k+23]-v[k+1]);
  }
  return null;
 };
}
function ground(s,x,z){const [cx,cz]=owner(x,z),mesh=neighbourhood(s).find(m=>x>=m.ground.bounds[0]&&x<m.ground.bounds[2]&&z>=m.ground.bounds[1]&&z<m.ground.bounds[3]);if(!mesh)return -Infinity;const hit={},t=S.rayBVH([x,10,z],[0,-1,0],mesh.ground.floor,Infinity,hit);return hit.normal?10-t:-Infinity;}
function surfaceSupport(s,q){
 if(!enabled(s)||active?.id!==renderKey(s))return null;
 const f=frame(s),point=M.mul(M.norm(q),s.radius),local=f.local(point),x=local[0],z=local[2];
 for(const mesh of active.groups){
  const bounds=mesh.ground?.bounds,floor=mesh.ground?.floor;
  if(!bounds||!floor||x<bounds[0]||x>=bounds[2]||z<bounds[1]||z>=bounds[3])continue;
  const top=mesh.ground.top??10,hit={},distance=S.rayBVH([x,top,z],[0,-1,0],floor,Infinity,hit);if(!hit.normal)continue;
  const localPoint=[x,top-distance,z],worldPoint=mesh.world(localPoint),normal=M.norm(mesh.basis.reduce((sum,axis,i)=>M.add(sum,M.mul(axis,hit.normal[i])),[0,0,0]));
  if(M.dot(normal,M.mul(M.norm(worldPoint),-1))<0)for(let i=0;i<3;i++)normal[i]*=-1;
  return {point:worldPoint,normal,direction:M.norm(worldPoint),heightKm:s.radius-M.length(worldPoint),triangleId:mesh.chunk?.cellId||mesh.chunk?.key||'connected-ground',coordinate:[x,z],source:'connected-ground-collision-triangle'};
 }
 return null;
}
function controller(s){const f=frame(s);f.ground={connected:true,sample:(x,z)=>ground(s,x,z)};return f;}
function suspend(){worker?.terminate();worker=null;pending=null;active=null;target=null;rebase=null;rebaseReady=null;generation++;revision++;}
function setBudget(value){if(!Number.isFinite(value)||value<1)throw Error('Invalid ground budget');budget=value;trim(0);}
function dispose(){suspend();cache.clear();bytes=0;waits=0;clock=0;cancelled=0;evictions=0;budget=BUDGET;}
root.SphereGround={suspend,dispose,enabled,frame,geographic,height,owner,build,neighbourhood,geometry,rimCut,ground,plantingSurface,surfaceSupport,controller,request,pump,rebaseWalking,addressAt,geographicCell,cacheKey,renderKey,setBudget,available(s){if(!enabled(s))return false;request(s);const p=frame(s).local(s.position);return active?.id===renderKey(s)&&active.groups.some(m=>m.chunk.cells===FINE&&p[0]>=m.ground.bounds[0]&&p[0]<m.ground.bounds[2]&&p[2]>=m.ground.bounds[1]&&p[2]<m.ground.bounds[3]);},SIZE,FINE,COARSE,support(s,x,z){request(s);const ok=active?.id===renderKey(s)&&active.groups.some(m=>m.chunk.cells===FINE&&x>=m.ground.bounds[0]&&x<m.ground.bounds[2]&&z>=m.ground.bounds[1]&&z<m.ground.bounds[3]);if(!ok)waits++;return ok;},ready(s){if(rebase&&renderKey(s)===rebase.from){if(!rebaseReady)return false;rebaseWalking(s);}request(s);return active?.signature===renderKey(s)+':'+bounds(s).x+':'+bounds(s).z;},has(mesh){return [...cache.values()].some(e=>e.mesh===mesh||e.mesh.ground.rim?.wall===mesh)||pending?.hydrated===mesh||pending?.hydrated?.ground.rim?.wall===mesh;},get revision(){return revision;},get needsFrame(){return !!target;},get info(){return {chunks:active?.groups.length||0,cache:cache.size,bytes:bytes+(pending?.mesh?sizeOf(pending.mesh):0),pendingBytes:pending?.mesh?sizeOf(pending.mesh):0,budget,buildMs,queue:target?[...target.wanted].filter(k=>!cacheUsable(k,target.id)).length:0,waits,cancelled,evictions,stableIdentity:true};}};
root.SphereGround.setForestAtlas=setForestAtlas;
root.SphereGround.forestStand=localStand;
root.SphereGround.canPlant=(s,f,x,z,radius)=>{const q=M.norm(f.world([x,0,z])),survey=localSurvey(s);return !C.missing(q,s)&&!M.inBreach(q,s)&&(!survey||plantingOffset(survey,q,s)>radius+2);};
root.SphereGround.setApronSurvey=setApronSurvey;
root.SphereGround.nearApron=nearApron;
root.SphereGround.nearFrontage=nearFrontage;
})(typeof window==='undefined'?globalThis:window);
