/* Biome surface: draw the atlas on the Sphere's inner surface.
 *
 * Main's surface shader gets one extra step. After it has chosen the ground
 * material for a pixel, the atlas decides what that point is (sphere-atlas.js,
 * repeated here as GLSL) and draws it:
 *   blank plot          Main's own ground, drained of colour: bare Builder structure, no collection declared;
 *   under construction  blank, with scaffold striping;
 *   placed biome        the pack's regional colours and pattern, with or without local detail;
 *   border              roof decks and longitudinal service strips;
 *   transport trunk     wider roofed rights of way along the waist edges and six meridians;
 *   polar megalopolis   a lit radial grid beyond the last row.
 * Lighting, shades, wounds, atmosphere and depth stay exactly as Main computes them.
 *
 * Each plot uses three texels for base colour, accent and geographic bounds. Subpixel deck coverage
 * depends on the projected footprint. Surveyed structures supply their own footprint.
 */
(function () {
  'use strict';

  const UNIT = 5, WIDTH = 128;
  const surveyBase = document.currentScript?.src ? new URL('assets/surface-survey/',document.currentScript.src) : null;
  async function readSurveys(){
    const get=async url=>{const r=await fetch(new URL(url,surveyBase));if(!r.ok)throw Error('Surface survey '+url+' returned '+r.status);return r;};
    const sites=await (await get('survey.json')).json();
    let rows=0;
    for(const site of sites){
      site.row=rows;
      let rgba=new Uint8Array(await (await get(site.id+'.rgba')).arrayBuffer()),size=site.width;
      if(size!==128 || rgba.length!==size*size*4)throw Error('Invalid surface survey '+site.id);
      site.levels=[];
      while(size>=1){
        site.levels.push(rgba);rows+=Math.ceil(size*size/WIDTH);
        if(size===1)break;
        const half=size/2,next=new Uint8Array(half*half*4);
        for(let y=0;y<half;y++)for(let x=0;x<half;x++)for(let k=0;k<4;k++){
          const i=(2*y*size+2*x)*4+k;
          next[(y*half+x)*4+k]=Math.round((rgba[i]+rgba[i+4]+rgba[i+4*size]+rgba[i+4*size+4])/4);
        }
        size=half;rgba=next;
      }
    }
    return {sites,rows};
  }
  const SLOT = 'surfaceMaterial(q,delta,footprint,ts*uRadius)';
  const PATTERNS = { field: 0, works: 1, plain: 2 };
  const BLANK = 0, CONSTRUCTION = 1, INSTALLED = 2;
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const f = x => { const s = String(+x.toPrecision(10)); return /[.e]/.test(s) ? s : s + '.'; };

  function glsl(A) {
    return `
uniform highp sampler2D uInstalledBiomes;
uniform int uInstalledBiomesOn;
uniform float uAtlasRadiusKm;
uniform vec3 uAtlasAxis,uAtlasRight,uAtlasUp;
uniform vec4 uBorderChart,uBorderSurvey,uTransportChart,uTransportWidths,uMineralFrontage;
uniform vec4 uAtlasLocalEast,uAtlasLocalNorth,uAtlasLocalGrid;
uniform vec4 uWorksSurvey,uMeadowSurvey,uWorksDistrict,uMeadowFields,uGroveSurvey;
vec4 surveyLevel(vec2 uv,int level,int row){
 int side=128;
 for(int i=0;i<7;i++){if(i>=level)break;row+=(side*side+${WIDTH-1})/${WIDTH};side/=2;}
 vec2 at=uv*float(side)-.5;ivec2 base=ivec2(floor(at));vec2 f=fract(at);vec4 result=vec4(0.);
 for(int y=0;y<2;y++)for(int x=0;x<2;x++){
  ivec2 q=clamp(base+ivec2(x,y),ivec2(0),ivec2(side-1));int i=q.y*side+q.x;
  result+=texelFetch(uInstalledBiomes,ivec2(i%${WIDTH},row+i/${WIDTH}),0)*(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y);
 }
 return result;
}
uniform vec2 uAtlasObserverLatitude,uAtlasLocalHalls,uAtlasLocalMineral;uniform float uAtlasSteelReach;uniform vec4 uSurveyPaving;uniform vec3 uSurveyDoors,uSurveyHalfWidths;
float transportCoverage(float d,float halfWidth,float pixelKm){
 float halfPixel=max(.0001,pixelKm*.5);
 return clamp((min(d+halfPixel,halfWidth)-max(d-halfPixel,-halfWidth))/(2.*halfPixel),0.,1.);
}
// All slopes in the camera chart are small. This odd atan expansion keeps a
// metre-scale difference near zero instead of subtracting two rounded longitudes.
vec2 chartAtan(vec2 slope){
 vec2 t=slope*slope;
 return slope*(1.+t*(-1./3.+t*(1./5.+t*(-1./7.+t/9.))));
}
vec3 transportMaterial(float across,float along,float halfWidth,float pixelKm){
 float ratio=across/halfWidth;
 float service=transportCoverage(abs(ratio-.74)*halfWidth,halfWidth*.055,pixelKm);
 float bays=cos(along*.0245437)*cos(across/max(halfWidth,1.)*2.8)*(1.-smoothstep(24.,120.,pixelKm));
 return mix(vec3(.32,.37,.35)*(.96+.055*bays),vec3(.25,.28,.255),service);
}
vec3 installedBiomeMaterial(vec3 original,vec3 q,vec3 delta,float pixel,float distanceKm){
 if(uInstalledBiomesOn==0)return original;
 float mapWeight=smoothstep(1000.,12000.,distanceKm),ownerWeight=mapWeight;
 const float ROW=${f(A.ROW)},LIMIT=${f(A.LIMIT)},ATLAS_TAU=6.283185307179586;
 float lat=asin(clamp(dot(q,uAtlasAxis),-1.,1.)),lon=atan(dot(q,uAtlasUp),dot(q,uAtlasRight));
 float grey=dot(original,vec3(.3333)),cosLat=max(.05,cos(lat));
 vec3 col;
 if(abs(lat)>=LIMIT){
  float ring=abs(fract((abs(lat)-LIMIT)/ROW*6.)-.5),spoke=abs(fract(lon/ATLAS_TAU*48.)-.5);
  float lines=(1.-smoothstep(.04,.10,min(ring,spoke)))*clamp(ROW/(pixel*400.),0.,1.);
  col=mix(vec3(grey)*.5+vec3(.02,.025,.035),vec3(.80,.68,.44),lines*.7);
 }else{
  float fr=(lat+LIMIT)/ROW,rowF=min(floor(fr),${f(A.ROWS - 1)}),mid=(rowF+.5)*ROW-LIMIT;
  float n=max(${f(A.MIN_COLUMNS)},floor(${f(A.EQUATOR_COLUMNS)}*cos(mid)+.5)),fc=fract(lon/ATLAS_TAU+.5)*n,colF=clamp(floor(fc),0.,n-1.);
  vec2 local=vec2(fc-colF,fr-rowF),p=local*2.-1.;
  vec4 P=texelFetch(uInstalledBiomes,ivec2(int(colF),int(rowF)),0),A=texelFetch(uInstalledBiomes,ivec2(int(colF),int(rowF)+${A.ROWS}),0);
  float detail=clamp(ROW/(pixel*60.)-.2,0.,1.);
  col=mix(original,vec3(grey),.62)*.80;
  vec4 bounds=texelFetch(uInstalledBiomes,ivec2(int(colF),int(rowF)+${A.ROWS*2}),0);
  vec2 offset=p/max(bounds.xy,vec2(.000001));
  bool inside=bounds.z>.5 ? dot(offset,offset)<=1. : max(abs(offset.x),abs(offset.y))<=1.;
  if(P.a>1.5 && inside){
   ownerWeight=1.;
   // A placed plot has its surveyed material even with all near meshes evicted.
   // The angular pixel footprint filters the exact assignment at its perimeter.
   float radial=bounds.z>.5?length(offset):max(abs(offset.x),abs(offset.y));
   float edgeAA=max(.0000001,fwidth(radial));
   float coverage=smoothstep(-edgeAA,edgeAA,1.-radial);
   vec3 look=P.rgb;
   vec4 district=bounds.w==1.?uWorksDistrict:uMeadowFields;
   if(bounds.w>0. && district.w>0. && distanceKm<1200.){
    vec2 uv=(district.xy+vec2(dot(delta,uAtlasLocalEast.xyz),dot(delta,uAtlasLocalNorth.xyz)))*district.w+.5;
    if(all(greaterThan(uv,vec2(0.)))&&all(lessThan(uv,vec2(1.)))){
     float lod=clamp(log2(max(1.,128.*max(length(dFdx(uv)),length(dFdy(uv))))),0.,7.);
     int lo=int(floor(lod)),row=int(district.z);
     look=mix(surveyLevel(uv,lo,row),surveyLevel(uv,min(lo+1,7),row),fract(lod)).rgb;
    }
   }
   vec4 tile=bounds.w==1.?uWorksSurvey:uMeadowSurvey;
   if(bounds.w>0. && tile.w>0. && distanceKm<500.){
    vec2 en=tile.xy+vec2(dot(delta,uAtlasLocalEast.xyz),dot(delta,uAtlasLocalNorth.xyz));
    vec2 uv=en*tile.w+.5;
    if(all(greaterThanEqual(uv,vec2(0.))) && all(lessThanEqual(uv,vec2(1.)))){
     float level=clamp(log2(max(1.,max(length(dFdx(uv)),length(dFdy(uv)))*128.)),0.,7.);
     int lo=int(floor(level));
     look=mix(surveyLevel(uv,lo,int(tile.z)),surveyLevel(uv,min(lo+1,7),int(tile.z)),fract(level)).rgb;
    }
   }
   col=mix(mix(original,col,mapWeight),look,coverage);
  }else if(P.a>.5 && P.a<1.5){
   float stripe=abs(fract((p.x+p.y)*7.)-.5);
   col=mix(col,vec3(.62,.44,.12),.10+(1.-smoothstep(.12,.2,stripe))*.42*detail);
  }
  // Coverage is composited after native material, so close flight can see the same decks.
 }
 col=mix(original,col,ownerWeight);
 if(uGroveSurvey.w>0. && distanceKm<2400.){
  vec2 uv=.5+uGroveSurvey.w*(uGroveSurvey.xy+vec2(dot(delta,uAtlasLocalEast.xyz),dot(delta,uAtlasLocalNorth.xyz)));
  if(all(greaterThan(uv,vec2(0.))) && all(lessThan(uv,vec2(1.)))){
   float lod=clamp(log2(max(1.,max(length(dFdx(uv)),length(dFdy(uv)))*128.)),0.,7.);
   int lo=int(floor(lod)),at=int(uGroveSurvey.z);
   vec4 leaf=mix(surveyLevel(uv,lo,at),surveyLevel(uv,min(7,lo+1),at),fract(lod));
   col=leaf.rgb+col*(1.-leaf.a);
  }
 }
 // A global unit vector at one AU carries kilometre-scale error. Local meshes own finer joints.
 float px=max(.001,max(pixel,1.e-7)*uAtlasRadiusKm),along=0.,edge=1e19;
 vec3 eastT=-sin(lon)*uAtlasRight+cos(lon)*uAtlasUp;
 vec3 northT=cos(lat)*uAtlasAxis-sin(lat)*(cos(lon)*uAtlasRight+sin(lon)*uAtlasUp);
 vec3 dx=dFdx(q),dy=dFdy(q);
 float eastPx=max(px,(abs(dot(dx,eastT))+abs(dot(dy,eastT)))*uAtlasRadiusKm);
 float northPx=max(px,(abs(dot(dx,northT))+abs(dot(dy,northT)))*uAtlasRadiusKm),branchPx=px;
 float halfWidth=${f(A.TRANSPORT_ROOF_KM.branch*.5)};
 if(abs(lat)<LIMIT){
  float rowCoord=(lat+LIMIT)/ROW,middle=(floor(rowCoord)+.5)*ROW-LIMIT;
  float n=max(${f(A.MIN_COLUMNS)},floor(${f(A.EQUATOR_COLUMNS)}*cos(middle)+.5));
  float east=abs(fract((lon/ATLAS_TAU+.5)*n+.5)-.5)*ATLAS_TAU/n*cosLat;
  float north=abs(fract(rowCoord+.5)-.5)*ROW;
  edge=min(east,north)*uAtlasRadiusKm;
  branchPx=east<north?eastPx:northPx;
  along=(east<north?lat:lon*cos(middle))*uAtlasRadiusKm;
 }
 float meridian=abs(fract(lon/ATLAS_TAU*${f(A.TRUNK_MERIDIANS)}+.5)-.5)*ATLAS_TAU/${f(A.TRUNK_MERIDIANS)}*cosLat;
 float waist=abs(abs(lat)-3.*ROW);
 float trunk=min(meridian,waist)*uAtlasRadiusKm,trunkHalf=${f(A.TRANSPORT_ROOF_KM.trunk*.5)};
 float trunkPx=meridian<waist?eastPx:northPx;
 // The observer's sub-kilometre address is evaluated in double precision on the CPU.
 // Ray offsets remain accurate even where adding one small hall to a unit normal would round it away.
 vec2 en=vec2(dot(delta,uAtlasLocalEast.xyz),dot(delta,uAtlasLocalNorth.xyz));
 vec2 localPx=max(fwidth(en),vec2(.001));
 bool local=uAtlasLocalGrid.w>0. && distanceKm<uAtlasLocalGrid.w;
 float branchCover=transportCoverage(edge,halfWidth,branchPx),trunkCover=transportCoverage(trunk,trunkHalf,trunkPx);
 // The detailed hall chart has its own extent. A narrow roof can remain visible
 // far beyond it. Measure angular displacement from the observer in local metres,
 // including the curvature of parallels, until the wide-view samples take over.
 float chartWeight=1.-smoothstep(.022,.040,distanceKm/uAtlasRadiusKm);
 bool cameraGrid=uAtlasObserverLatitude.y>.12 && uAtlasLocalGrid.w>0.;
 if((cameraGrid && chartWeight>0.) || local){
  vec2 gridEN=en;
  float longitudeScale=1.;
  if(cameraGrid){
   float sl=uAtlasObserverLatitude.x,cl=uAtlasObserverLatitude.y;
   vec2 t=en/uAtlasRadiusKm;
   float radial=sqrt(max(0.,1.-dot(t,t)));
   float horizontal=radial*cl-t.y*sl,parallelRadius=length(vec2(horizontal,t.x));
   float correction=t.x*t.x/max(.001,parallelRadius+horizontal);
   gridEN=chartAtan(vec2(t.x/max(.001,horizontal),(t.y-sl*correction)/(radial+cl*correction)))*vec2(cl,1.)*uAtlasRadiusKm;
   longitudeScale=parallelRadius/cl;
  }
  float weight=cameraGrid?chartWeight:1.;
  float byNorth=uAtlasLocalGrid.x+gridEN.y;
  float byEast=((byNorth<0.?uAtlasLocalGrid.y:uAtlasLocalGrid.z)+gridEN.x)*longitudeScale;
  if(abs(lat)<LIMIT){
   float d=min(abs(byEast),abs(byNorth)),fp=abs(byEast)<abs(byNorth)?localPx.x:localPx.y;
   branchCover=mix(branchCover,transportCoverage(d,halfWidth,fp),weight);
   edge=mix(edge,d,weight);branchPx=mix(branchPx,fp,weight);
  }
  vec2 trunkEN=abs(vec2(uAtlasLocalEast.w,uAtlasLocalNorth.w)+gridEN)*vec2(longitudeScale,1.);
  float d=min(trunkEN.x,trunkEN.y),fp=trunkEN.x<trunkEN.y?localPx.x:localPx.y;
  trunkCover=mix(trunkCover,transportCoverage(d,trunkHalf,fp),weight);
  trunk=mix(trunk,d,weight);trunkPx=mix(trunkPx,fp,weight);
 }
 // In the detailed survey window the roof has physical height. Painting its footprint
 // on the land as well produces a second wall on an oblique approach.
 bool meshOwns=local && distanceKm<uAtlasSteelReach;
 if(meshOwns && uSurveyPaving.w>0.){
  vec2 localKm=uAtlasLocalHalls+en;
  if(uTransportChart.z!=0.)localKm=vec2(localKm.y,localKm.x*uTransportChart.z);
  float x=localKm.x-uSurveyPaving.x,reserve=min(.01,max(localPx.x,localPx.y)*.75+.0002);
  float outsideKm=abs(localKm.y)-uSurveyPaving.y;
  vec3 shoulder=abs(vec3(x)-uSurveyDoors)-uSurveyHalfWidths;
  float pavement=min(max(abs(x)-uSurveyPaving.w,outsideKm),max(min(shoulder.x,min(shoulder.y,shoulder.z)),outsideKm-uSurveyPaving.z));
  if(pavement < -reserve)discard;
 }
 if(meshOwns)branchCover=0.;
 if(uMineralFrontage.w>0.){
  float dl=atan(sin(lon-uMineralFrontage.y),cos(lon-uMineralFrontage.y));
  vec2 km=vec2(dl*cos(uMineralFrontage.x),lat-uMineralFrontage.x)*uAtlasRadiusKm;
  if(local)km=uAtlasLocalMineral+en;
  if(abs(uMineralFrontage.z)>1.5)km=km.yx;
  if(max(abs(km.x),abs(km.y))<20.){
   float shoulder=-uMineralFrontage.w+.5*max(0.,abs(km.x)-uMineralFrontage.w);
   float clear=clamp(.5+(sign(uMineralFrontage.z)*km.y-shoulder)/branchPx,0.,1.);
   // At orbital scale the whole recess occupies only a fraction of a pixel.
   branchCover*=1.-clear*min(1.,2.*uMineralFrontage.w/branchPx);
  }
 }
 if(trunkCover>0. && trunkCover>=branchCover){
  along=(meridian<waist?lat:lon*cos(3.*ROW))*uAtlasRadiusKm;
  col=mix(col,transportMaterial(trunk,along,trunkHalf,trunkPx),trunkCover);
 }else if(branchCover>0.)col=mix(col,transportMaterial(edge,along,halfWidth,branchPx),branchCover);
 // Draw the surveyed rooftop between the two parcels, including in the middle-distance shell.
 if(uBorderSurvey.z>0. && abs(lat-uBorderChart.x)<ROW){
  float dl=lon-uBorderChart.y,c=cos(lat),sl=sin(lat),ch=cos(uBorderChart.x),sh=sin(uBorderChart.x);
  vec2 en=vec2(c*sin(dl),ch*sl-sh*c*cos(dl));float h=length(en);
  vec2 km=en*(atan(h,sh*sl+ch*c*cos(dl))*uAtlasRadiusKm/max(h,.0000001))-uBorderChart.zw;
  float east=abs(dot(km,uBorderSurvey.xy)),north=dot(km,vec2(-uBorderSurvey.y,uBorderSurvey.x));
  float outside=max(east-uBorderSurvey.z,max(-north,north-uBorderSurvey.w));
  float aa=max(.01,pixel*uAtlasRadiusKm);
  float roof=(1.-smoothstep(-aa,aa,outside))*min(1.,uBorderSurvey.w/aa);
  if(roof>0.){
   float bays=cos(east/86.)*cos(north/57.)*(1.-smoothstep(15.,80.,aa));
   col=mix(col,vec3(.32,.37,.35)*(1.+.11*bays),roof);
  }
 }
 if(!meshOwns && uTransportWidths.w>0. && (local?abs(uAtlasLocalHalls.y+en.y):abs(lat-uTransportChart.x)*uAtlasRadiusKm)<240.){
  float dl=atan(sin(lon-uTransportChart.y),cos(lon-uTransportChart.y));
  vec2 km=vec2(dl*cos(uTransportChart.x),lat-uTransportChart.x)*uAtlasRadiusKm;
  if(local)km=uAtlasLocalHalls+en;
  if(uTransportChart.z!=0.)km=vec2(km.y,km.x*uTransportChart.z);
  float bay=clamp(floor(km.x/200.+.5),-1.,1.);
  float width=bay<-.5?uTransportWidths.x:(bay>.5?uTransportWidths.z:uTransportWidths.y);
  float hall=width>0.?max(abs(km.x-bay*200.)-16.,abs(km.y)-width):1.e10;
  // The geographic grid already carries the through wall. Stations add
  // their wider roofs only over their actual surveyed footprint.
  float aa=local?max(.015,max(localPx.x,localPx.y)):max(.015,pixel*uAtlasRadiusKm);
  float roof=(1.-smoothstep(-aa,aa,hall))*min(1.,width/aa);
  col=mix(col,transportMaterial(abs(km.y),km.x,width,aa),roof);
 }
 return col;
}
// Wide views in standalone pack skies do not have a camera-relative shell ray.
vec3 installedBiomeMaterial(vec3 original,vec3 q,float pixel,float distanceKm){
 return installedBiomeMaterial(original,q,vec3(0.),pixel,distanceKm);
}
`;
  }

  function assemble(fragment, A) {
    if (fragment.split(SLOT).length !== 2 || fragment.split('const float PI=').length !== 2) throw Error('Main surface shader changed; the atlas slot was not found.');
    // A uniform upper bound prevents drivers from expanding hundreds of iterations at link time.
    // The original loops broke on these same limits, including a zero edge or plate count.
    fragment=fragment.replaceAll('for(int i=0;i<18;i++){if(i>=uPlateCount)break;','for(int i=0;i<min(uPlateCount,18);i++){')
      .replaceAll('for(int k=0;k<256;k++){if(k>=count)break;','for(int k=0;k<min(count,256);k++){')
      .replaceAll('for(int i=0;i<128;i++){if(i>=uPackEdges)break;','for(int i=0;i<min(uPackEdges,128);i++){');
    // ANGLE inlines the finite-star ray integrator at every call site. A pixel
    // has only one receiver. Select it once for the ground, Shade or eclipse
    // view, preserving the inspected face's self-shadow exclusion.
    if(fragment.includes('float structuralShadeMargin(')){
      const select=`
float visibleReceiverLight(int kind,vec3 d,vec3 q,float depth,int diskIndex){
 if(uMode==2||uMode==4)return 0.;
 vec3 receiver=q;int exclude=-1;
 if(uMode==5){if(kind!=0)return 0.;receiver=normalize(camera()+d*depth);}
 else if(uCollection!=1)return 0.;
 else if(kind==1){
  receiver=camera()+d*depth;
  vec3 radial=normalize(receiver),normal=uShadeShape>=2?radial:uDiskNormals[diskIndex].xyz;
  if(dot(d,normal)<=0.||dot(normal,radial)<=0.)return 0.;
  exclude=diskIndex;
 }else if(kind!=0)return 0.;
 return collectionLightExcept(receiver,exclude);
}
`;
      const diagnostic='if(uMode==5){fragColor=vec4(vec3(kind==0?collectionLight(normalize(camera()+d*obj)):0.),1.);return;}';
      const ground='uCollection==1?collectionLight(q):lightFraction(q)';
      const shade='float sunlight=cosine>0.?collectionLightExcept(hit,diskIndex):0.;';
      for(const slot of [diagnostic,ground,shade]){
        if(fragment.split(slot).length!==2)throw Error('The Main stellar receiver slot changed.');
      }
      fragment=fragment.replace('void main(){',select+'void main(){')
        .replace(diagnostic,'float receiverLight=visibleReceiverLight(kind,d,q,obj,diskIndex);if(uMode==5){fragColor=vec4(vec3(receiverLight),1.);return;}')
        .replace(ground,'uCollection==1?receiverLight:lightFraction(q)')
        .replace(shade,'float sunlight=receiverLight;');
    }
    return fragment.replace('const float PI=', glsl(A) + '\nconst float PI=').replace(SLOT, 'installedBiomeMaterial(' + SLOT + ',q,delta,footprint/uRadius,ts*uRadius)');
  }

  // The final band stores normalized half-extents and the ellipse flag.
  function build(A, installed, lookOf, declared, surveys=[]) {
    const data = new Float32Array(WIDTH * A.ROWS * 3 * 4), byPlot = new Map(installed.map(item => [item.plot, item]));
    let construction = 0;
    for (let index = 0; index < A.TOTAL; index++) {
      const p = A.plot(index), at = (p.row * WIDTH + p.col) * 4, accent = ((p.row + A.ROWS) * WIDTH + p.col) * 4, item = byPlot.get(index);
      if (item) {
        const look = lookOf(item) ?? {}, survey=surveys.find(s=>s.id===(item.packId??item.id)), albedo = survey?.mean ?? look.albedo ?? [0.4, 0.4, 0.4], second = look.accent ?? albedo;
        data.set([albedo[0], albedo[1], albedo[2], INSTALLED], at);
        data.set([second[0], second[1], second[2], PATTERNS[look.pattern] ?? PATTERNS.plain], accent);
        const bounds=item.footprint;
        data.set([bounds?.east??1,bounds?.north??1,bounds?.shape==='ellipse'?1:0,survey?surveys.indexOf(survey)+1:0],accent+WIDTH*A.ROWS*4);
      } else if (declared.has(index)) { data[at + 3] = CONSTRUCTION; construction++; }
      else data[at + 3] = BLANK;
    }
    return { data, height: A.ROWS * 3, construction };
  }

  async function compile(gl, vertex, fragment) {
    const make = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; };
    const v = make(gl.VERTEX_SHADER, vertex), fs = make(gl.FRAGMENT_SHADER, fragment), program = gl.createProgram();
    gl.attachShader(program, v); gl.attachShader(program, fs); gl.linkProgram(program);
    const parallel = gl.getExtension('KHR_parallel_shader_compile');
    if (parallel) while (!gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) await sleep(50);   // never block the page
    const ok = gl.getProgramParameter(program, gl.LINK_STATUS);
    const log = ok ? '' : (gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(program) || 'link failed');
    gl.deleteShader(v); gl.deleteShader(fs);
    if (!ok) { gl.deleteProgram(program); throw Error('Atlas shader: ' + log.slice(0, 400)); }
    const uniforms = {};
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) { const info = gl.getActiveUniform(program, i); uniforms[info.name] = gl.getUniformLocation(program, info.name); }
    return { program, uniforms };
  }

  let state = { status: 'idle', plots: 0, installed: 0, construction: 0, textureBytes: 0, compileMs: 0, buildMs: 0, frames: 0 };

  async function start() {
    const deadline = performance.now() + 300000;
    while (!(window.SphereBiomeLibrary && window.SphereAtlas && window.SphereApp?.renderer) && performance.now() < deadline) await sleep(250);
    const library = window.SphereBiomeLibrary, renderer = window.SphereApp?.renderer, A = window.SphereAtlas;
    if (!library || !renderer || !A) return;
    await library.ready;
    if (typeof renderer.setSurfaceOverlay !== 'function') { state.status = 'unavailable: this Main renderer has no surface overlay hook'; return; }
    const gl = renderer.gl;
    let compiled = null, texture = null, disposed = false, enabled = true;

    const [{chartFor},{farEdgeM,halfLengthM},apronRules,{surveyForestWalk}]=await Promise.all([import('./packs/kit/surface-route.js'),import('./packs/kit/border-profile.js'),import('./packs/border-transport/0.10.0/district.mjs'),import('./packs/super-jungle/1.0.0/forest-walk.mjs')]);
    const surveys=await readSurveys(),{project}=await import('./packs/kit/surface-route.js');
    let surveyHomes=[],atlasPixels=null,groves=[],groveBand=null,worker=null,pending=null;
    const groveCache=new Map(),groveRows=surveys.sites[0].levels.reduce((n,a)=>n+Math.ceil(a.length/(WIDTH*4)),0);
    function requestGrove(grove,scene){
      if(pending || groveCache.has(grove.key))return;
      pending=grove.key;
      worker??=new Worker(new URL('../../grove-coverage-worker.js',surveyBase));
      worker.onmessage=({data})=>{
        pending=null;
        if(!groves.some(g=>g.key===data.key))return;
        if(groveCache.size>=4)groveCache.delete(groveCache.keys().next().value);
        groveCache.set(data.key,data.tile??null);
        if(data.error)console.warn('Grove surface survey',data.error);
        window.SphereApp.draw();
      };
      worker.postMessage({key:grove.key,state:scene,occurrence:grove.item.occurrence,district:border?.transport??null});
    }
    function uploadGrove(tile,row){
      let pixels=tile.rgba,side=128;
      while(side>=1){
        const rows=Math.ceil(side*side/WIDTH),data=new Float32Array(rows*WIDTH*4);
        for(let i=0;i<pixels.length;i++)data[i]=pixels[i]/255;
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,row,WIDTH,rows,gl.RGBA,gl.FLOAT,data);row+=rows;
        if(side===1)break;
        const half=side/2,next=new Uint8Array(half*half*4);
        for(let j=0;j<half;j++)for(let i=0;i<half;i++)for(let k=0;k<4;k++){
          const at=(2*j*side+2*i)*4+k;
          next[(j*half+i)*4+k]=Math.round((pixels[at]+pixels[at+4]+pixels[at+side*4]+pixels[at+side*4+4])*.25);
        }
        pixels=next;side=half;
      }
    }
    let revision=0,mineralFrontage=[0,0,0,0],transportChart=[0,0,0,0],transportWidths=[0,0,0,0],borderChart=[0,0,0,0],borderSurvey=[0,0,0,0];
    let border=null;
    const districtUniforms=new WeakMap();
    function surveyUniforms(d){
      let result=districtUniforms.get(d);
      if(!result){
        result={chart:[d.origin.latitude,d.origin.longitude,d.origin.axis==='meridian'?d.origin.acrossSign:0,0],
          widths:[-1,0,1].map(b=>(d.sites.find(s=>s.bay===b)?.widthM??0)/2000).concat(1)};
        districtUniforms.set(d,result);
      }
      return result;
    }
    function upload() {
      const started = performance.now(), items = library.placed().filter(item => Number.isInteger(item.plot) && !item.occurrence);
      const built = build(A, items, item => library.pack(item.packId)?.overview, new Set(library.underConstruction()),surveys.sites);
      surveyHomes=surveys.sites.map(site=>{
        const item=items.find(i=>(i.packId??i.id)===(site.pack??site.id));
        return item?A.byId(item.plotId):null;
      });
      const placed=library.placed();border=placed.find(i=>i.transport);
      const d=border?.transport;
      groves=placed.filter(i=>i.occurrence?.biome===1 && i.occurrence.tree).map(item=>({item,
        key:JSON.stringify([library.world.key,item.occurrence,d?.origin.key,d?.sites.map(s=>[s.x,s.widthM])])}));
      for(const k of groveCache.keys())if(!groves.some(g=>g.key===k))groveCache.delete(k);
      const forestItems=placed.filter(i=>i.occurrence?.biome===1&&i.occurrence.tree&&i.detailInstalled!==false);
      window.SphereGround?.setForestAtlas(forestItems,library.world?.params??{},
        item=>surveyForestWalk(window.SphereApp.getState(),item.occurrence,window,d));
      window.SphereGround?.setApronSurvey(d?{border,district:d,parameters:library.world.params}:null,apronRules);
      transportChart=d?surveyUniforms(d).chart:[0,0,0,0];
      const field=d?.mineralFrontage;
      mineralFrontage=field?[field.latitude,field.longitude,field.side*(field.edge.axis==='parallel'?1:2*field.edge.acrossSign),field.halfM/1000]:[0,0,0,0];
      transportWidths=d?surveyUniforms(d).widths:[0,0,0,0];
      const edge=library.placed().find(i=>i.outfall)?.outfall.edge,home=edge && A.byId(edge.near);
      const gate=home && chartFor(home,edge,library.world.params.radius);
      borderChart=gate?[home.latitude,home.longitude,gate.eastM/1000,gate.northM/1000]:[0,0,0,0];
      borderSurvey=gate?[Math.cos(gate.angle),Math.sin(gate.angle),Math.min(gate.halfWidthM,halfLengthM)/1000,farEdgeM/1000]:[0,0,0,0];
      api.mapData=()=>({data:built.data,width:WIDTH,height:built.height,revision,mineralFrontage,borderChart,borderSurvey,transportChart,transportWidths});
      revision++;
      const priorActive = gl.getParameter(gl.ACTIVE_TEXTURE);
      gl.activeTexture(gl.TEXTURE0 + UNIT);
      const priorBinding = gl.getParameter(gl.TEXTURE_BINDING_2D);
      texture ??= gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if(!atlasPixels){
        const totalRows=built.height+surveys.rows+groveRows;
        atlasPixels=new Float32Array(WIDTH*totalRows*4);
        atlasPixels.set(built.data);
        let row=built.height;
        for(const site of surveys.sites)for(const level of site.levels){
          for(let i=0;i<level.length;i++)atlasPixels[row*WIDTH*4+i]=level[i]/255;
          row+=Math.ceil(level.length/(WIDTH*4));
        }
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,WIDTH,totalRows,0,gl.RGBA,gl.FLOAT,atlasPixels);
      }else{
        // Survey pixels are immutable. Only dirty assignment spans go to the GPU.
        for(let row=0;row<built.height;row++){
          let first=WIDTH,last=-1;
          for(let x=0;x<WIDTH;x++)for(let c=0;c<4;c++){
            const i=(row*WIDTH+x)*4+c;
            if(built.data[i]!==atlasPixels[i]){first=Math.min(first,x);last=x;atlasPixels[i]=built.data[i];}
          }
          if(last>=first){
            const i=(row*WIDTH+first)*4,n=last-first+1;
            gl.texSubImage2D(gl.TEXTURE_2D,0,first,row,n,1,gl.RGBA,gl.FLOAT,atlasPixels.subarray(i,i+4*n));
          }
        }
      }
      gl.bindTexture(gl.TEXTURE_2D, priorBinding); gl.activeTexture(priorActive);
      Object.assign(state, { plots: A.TOTAL, installed: library.installed().filter(i=>Number.isInteger(i.plot)).length, placed: items.length, construction: built.construction, textureBytes: atlasPixels.byteLength, buildMs: +(performance.now() - started).toFixed(2) });
      window.SphereApp.draw();
    }

    const owner = {
      usesRenderer: value => value === renderer,
      programFor: core => (!disposed && enabled && compiled && core.layoutVersion === 2 ? compiled : null),
      withFrame(core, uniforms, draw) {
        const frame = window.SphereWorld.frame(core), priorActive = gl.getParameter(gl.ACTIVE_TEXTURE);
        gl.activeTexture(gl.TEXTURE0 + UNIT);
        const priorBinding = gl.getParameter(gl.TEXTURE_BINDING_2D);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        const M=window.SphereMath,q=M.norm(core.position),lat=Math.asin(Math.max(-1,Math.min(1,M.dot(q,frame.axis)))),
          lon=Math.atan2(M.dot(q,frame.up),M.dot(q,frame.right)),c=Math.cos(lat),r=core.radius,tau=2*Math.PI;
        const east=M.sub(M.mul(frame.up,Math.cos(lon)),M.mul(frame.right,Math.sin(lon)));
        const north=M.sub(M.mul(frame.axis,c),M.mul(M.add(M.mul(frame.right,Math.cos(lon)),M.mul(frame.up,Math.sin(lon))),Math.sin(lat)));
        const nearest=[null,null,null,null];
        for(let i=0;i<surveys.sites.length;i++){
          const site=surveys.sites[i],home=surveyHomes[i];
          if(!home || (site.station && (site.world!==library.world.key || site.plot!==home.id ||
              !border?.transport?.sites.some(s=>s.address.key===site.station))))continue;
          const p=project(home,lat,lon,r*1000),e=p.eastM-site.center[0],n=p.northM-site.center[1];
          const slot=site.station?1:i,gap=Math.hypot(e,n);
          if(gap<(site.spanM>2000?1200000:500000) && (!nearest[slot] || gap<nearest[slot].gap))
            nearest[slot]={site,e,n,gap};
        }
        ['uWorksSurvey','uMeadowSurvey','uWorksDistrict','uMeadowFields'].forEach((name,i)=>{
          const near=nearest[i],u=uniforms[name];
          if(near)gl.uniform4f(u,near.e*.001,near.n*.001,A.ROWS*3+near.site.row,1000/near.site.spanM);
          else gl.uniform4f(u,0,0,0,0);
        });
        let found=null;
        for(const g of groves){
          const o=g.item.occurrence,offset=project(o,lat,lon,r*1000);
          const gap=Math.hypot(offset.eastM-o.tree.local.eastM,offset.northM-o.tree.local.northM);
          if(gap<2400000 && (!found || gap<found.gap))found={g,offset,gap};
        }
        const groveTile=found && groveCache.get(found.g.key);
        if(groveTile){
          const base=A.ROWS*3+surveys.rows;
          if(groveBand!==found.g.key){uploadGrove(groveTile,base);groveBand=found.g.key;}
          gl.uniform4f(uniforms.uGroveSurvey,(found.offset.eastM-groveTile.center[0])*.001,(found.offset.northM-groveTile.center[1])*.001,base,1000/groveTile.spanM);
        }else{
          gl.uniform4f(uniforms.uGroveSurvey,0,0,0,0);
          if(found && !pending && !groveCache.has(found.g.key))requestGrove(found.g,window.SphereApp.getState());
        }
        state.groveSummaries=groveCache.size;state.groveTriangles=groveTile?.triangles??0;
        const row=Math.round((lat+A.LIMIT)/A.ROW);
        const longitudeGap=(step,origin=0)=>{const n=(lon-origin)/step;return (n-Math.round(n))*step*c*r;};
        const rowGap=i=>longitudeGap(tau/A.columns(Math.max(0,Math.min(A.ROWS-1,i))),-Math.PI);
        const siteOrigin=center=>[Math.atan2(Math.sin(lon-center[1]),Math.cos(lon-center[1]))*Math.cos(center[0])*r,(lat-center[0])*r];
        gl.uniform2f(uniforms.uAtlasObserverLatitude,Math.sin(lat),c);
        gl.uniform4f(uniforms.uAtlasLocalEast,...east,longitudeGap(tau/A.TRUNK_MERIDIANS));
        gl.uniform4f(uniforms.uAtlasLocalNorth,...north,(lat-(lat<0?-3:3)*A.ROW)*r);
        gl.uniform4f(uniforms.uAtlasLocalGrid,(lat+A.LIMIT-row*A.ROW)*r,rowGap(row-1),rowGap(row),Math.min(8000,r*.003));
        const localDistrict=border?.districts?.length?surveyUniforms(apronRules.borderAt(border,lat,lon).transport):null;
        const halls=localDistrict?.chart??transportChart;
        gl.uniform2fv(uniforms.uAtlasLocalHalls,siteOrigin(halls));
        gl.uniform2fv(uniforms.uAtlasLocalMineral,siteOrigin(mineralFrontage));
        const stage=window.SphereStageFrame,paving=stage?.surveyPaving?.(core);
        gl.uniform1f(uniforms.uAtlasSteelReach,stage?.surveySteelReach?.(core)??0);
        gl.uniform4f(uniforms.uSurveyPaving,(paving?.address.chainageM??0)*.001,(paving?.widthM??0)*.0005,apronRules.apronRunM*.001,paving?apronRules.hallHalfM*.001:0);
        if(paving){
          const half=apronRules.apronHalfWidthsM;
          gl.uniform3f(uniforms.uSurveyHalfWidths,half[0]*.001,half[1]*.001,half[3]*.001);
          gl.uniform3f(uniforms.uSurveyDoors,paving.routes[0].nearDoor[0]*.001,paving.routes[1].nearDoor[0]*.001,paving.routes[3].nearDoor[0]*.001);
        }
        gl.uniform1f(uniforms.uAtlasRadiusKm, core.radius);
        gl.uniform4fv(uniforms.uMineralFrontage,mineralFrontage);
        gl.uniform4fv(uniforms.uTransportChart,halls);gl.uniform4fv(uniforms.uTransportWidths,localDistrict?.widths??transportWidths);
        gl.uniform4fv(uniforms.uBorderChart,borderChart);gl.uniform4fv(uniforms.uBorderSurvey,borderSurvey);
        gl.uniform1i(uniforms.uInstalledBiomes, UNIT); gl.uniform1i(uniforms.uInstalledBiomesOn, 1);
        gl.uniform3fv(uniforms.uAtlasAxis, frame.axis); gl.uniform3fv(uniforms.uAtlasRight, frame.right); gl.uniform3fv(uniforms.uAtlasUp, frame.up);
        try { draw(); } finally { gl.uniform1i(uniforms.uInstalledBiomesOn,0); gl.activeTexture(gl.TEXTURE0 + UNIT); gl.bindTexture(gl.TEXTURE_2D, priorBinding); gl.activeTexture(priorActive); state.frames++; }
      },
      inspect: () => ({ ...state }),
      dispose() { if (disposed) return; disposed = true; worker?.terminate(); groveCache.clear(); if (compiled && compiled!==shared) gl.deleteProgram(compiled.program); if (texture) gl.deleteTexture(texture); compiled = texture = null; }
    };

    // The normal bootstrap links the atlas into Main once. Standalone hosts can still supply the original shell.
    const shared=renderer.modernUniforms?.uInstalledBiomes
      ? {program:renderer.modernProgram,uniforms:renderer.modernUniforms} : null;
    let compiling = false;
    const refresh = async () => {
      if (disposed || compiling) return;
      try {
        if (!compiled) {
          compiling = true;
          state.status = 'compiling';
          const started = performance.now();
          compiled = shared ?? await compile(gl, window.SphereShaders.vertex, assemble(window.SphereShaders.fragment, A));
          state.compileMs = Math.round(performance.now() - started);
          upload();
          renderer.setSurfaceOverlay(owner);
        } else upload();
        state.status = 'ready';
        window.SphereApp.draw();
      } catch (error) { state.status = 'failed: ' + error.message; console.warn('Biome surface', error); } finally { compiling = false; }
    };
    window.addEventListener('sphere-biomes-changed', refresh);
    api.show = value => { enabled = value !== false; window.SphereApp.draw(); };
    await refresh();
  }

  const api = { inspect: () => ({ ...state }), build, assemble, glsl, mapData:()=>null, show() {} };
  window.SphereBiomeSurface = api;
  api.ready=start();
})();
