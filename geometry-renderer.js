/* Camera-relative triangle pass sharing logarithmic ray-distance depth with analytic bodies. */
(function(){
'use strict';const M=SphereMath;
function link(gl,vs,fs){
 const p=gl.createProgram();
 for(const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
  const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);gl.attachShader(p,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(p);return p;
}
function uniforms(gl,p){
 if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||'Shader program could not be linked.');
 const u={};
 for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){const name=gl.getActiveUniform(p,i).name;u[name]=gl.getUniformLocation(p,name);}
 return {p,u};
}
function program(gl,vs,fs){const p=link(gl,vs,fs);try{return uniforms(gl,p);}catch(error){gl.deleteProgram(p);throw error;}}
program.prepare=async function(gl,vs,fs,isDisposed){
 const p=link(gl,vs,fs),parallel=gl.getExtension('KHR_parallel_shader_compile');
  // A station window can prepare this program while Main has no frame to present.
  if(parallel)gl.flush();
 try{
  while(parallel&&!gl.getProgramParameter(p,parallel.COMPLETION_STATUS_KHR)){
   if(isDisposed()||gl.isContextLost())throw Error('The graphics context closed while preparing the scene.');
   await new Promise(r=>setTimeout(r,32));
  }
  if(isDisposed())throw Error('The scene renderer closed.');
  return uniforms(gl,p);
 }catch(error){gl.deleteProgram(p);throw error;}
};
// Conservative oriented-box/frustum rejection. Residency and shadow casters
// retain the full set; only the colour pass rejects wholly invisible meshes.
function visible(mesh,s,b,aspect){
 if(!mesh.count)return false;const box=mesh.bvh;if(!box)return true;
 const middle=box.min.map((v,i)=>(v+box.max[i])*.5),half=box.min.map((v,i)=>(box.max[i]-v)*.5),centre=M.sub(mesh.origin,s.position);
 for(let i=0;i<3;i++)for(let k=0;k<3;k++)centre[k]+=mesh.basis[i][k]*middle[i];
 const tan=Math.tan(M.radians(s.fov)*.5),planes=[b.f,M.add(M.mul(b.f,tan),b.r),M.sub(M.mul(b.f,tan),b.r),M.add(M.mul(b.f,tan/aspect),b.u),M.sub(M.mul(b.f,tan/aspect),b.u)];
 return planes.every(p=>M.dot(centre,p)+mesh.basis.reduce((r,axis,i)=>r+Math.abs(M.dot(axis,p))*half[i],0)>=-.000001);
}
const vertex=`#version 300 es
precision highp float;
layout(location=0)in vec3 position;layout(location=1)in vec3 normal;layout(location=2)in vec3 albedo;layout(location=3)in float material;layout(location=4)in float emission;
uniform float uGroveTime;uniform vec3 uOriginRelative,uMeshX,uMeshY,uMeshZ,uForward,uRight,uUp;uniform float uFov;uniform vec2 uResolution;
out vec3 vRelative,vNormal,vAlbedo,vLocal,vLocalNormal;flat out float vMaterial,vEmission;
void main(){
 vec3 pos=position;float phase=mod(uGroveTime,3.2);
 if(material==-21.){float free=albedo.r*albedo.r;if(emission<0.)free*=1.-smoothstep(.65,1.,albedo.r);float w=sin(.81*uGroveTime+emission*6.2)+.26*sin(2.4*uGroveTime+emission*11.);
  pos.x+=.000052*free*w;pos.z+=.000029*free*sin(.67*uGroveTime+emission*4.);pos.y+=.000024*free*w;}
 if(material==-24.){float t=clamp((phase-.92)/sqrt(2.*emission/9.81),0.,1.);pos.y-=.001*emission*t*t;}
 vec3 p=uOriginRelative+pos.x*uMeshX+pos.y*uMeshY+pos.z*uMeshZ;vRelative=p;vNormal=normal.x*uMeshX+normal.y*uMeshY+normal.z*uMeshZ;vLocalNormal=normal;vAlbedo=albedo;vMaterial=material;vEmission=emission;vLocal=position;float z=dot(p,uForward),t=tan(uFov*.5);gl_Position=vec4(dot(p,uRight)/t,dot(p,uUp)/t*uResolution.x/uResolution.y,z-.00002,z);}
`;
function terrainFragment(){
  const fragment=SphereShaders.geometryFragment||SphereShaders.fragment,sharedBase=fragment.slice(0,fragment.lastIndexOf('void main(){')).replace('in vec2 vUV;',''),shared=sharedBase+(sharedBase.includes('uniform int uMeadowMaterialRevision;')?'':'\nuniform int uMeadowMaterialRevision;vec3 meadowGroundLighting(vec3 radiance,vec3 delta,float direct,vec3 fill){return radiance;}\nvec3 meadowGroundNormal(vec3 n,vec3 delta){return n;}float meadowGroundSpec(vec3 delta,vec3 n,vec3 v,float direct){return 0.;}\n');
  const atlas=window.SphereBiomeSurface && window.SphereAtlas;
  const regionSource=shared.includes('vec3 installedBiomeMaterial(')?'':atlas?SphereBiomeSurface.glsl(atlas):'vec3 installedBiomeMaterial(vec3 c,vec3 q,vec3 delta,float p,float d){return c;}';
  return shared+regionSource+`
in vec3 vRelative,vNormal,vAlbedo,vLocal,vLocalNormal;flat in float vMaterial,vEmission;
uniform float uGroveTime;uniform float uSiteLight,uDetailFeature,uPixelFocal,uGroundPatchRadius;uniform int uMaterialPlate,uStructureMaterial,uConnectedGround;uniform vec3 uMaterialOffset,uMaterialX,uMaterialY,uMaterialZ;uniform vec3 uSiteFill;
vec3 fieldGround(int id,vec3 p,float footprint){vec3 col=WORLD_ALBEDO[id];float n=noise(p*35.)*.60+noise(p*110.)*.4;
 if(id==0||id==1)col=mix(vec3(.032,.024,.013),col*.85,n);
 else if(id==4)col=mix(col*.55,col*1.45,n);
 else col*=.66+.68*n;
 float small=1.-smoothstep(.0002,.001,footprint);float pebbles=noise(p*2100.)*.65+noise(p*7300.)*.35;col*=mix(1.,.72+.56*pebbles,small);
 if(id==5){vec2 tile=p.xz/.012;float seams=panelLine(tile,max(.0001,footprint/.012));col*=1.-seams*.65;}
 if(id==8||id==9){float veins=pow(1.-abs(noise(p*400.)*2.-1.),16.);col+=WORLD_ALBEDO[id]*veins*.5*small;}
 return col;}
float groveCascade(vec3 relative,vec3 n,int cascade){
 float extent=cascade==0?uShadowScale.x:uShadowScale.y,texel=2.*extent/uShadowScale.w;
 float nl=clamp(dot(n,-uShadowRay),0.,1.);
 vec3 p=relative-uShadowCentre[cascade]+n*texel*(.22+.60*(1.-nl));
 vec2 uv=vec2(dot(p,uShadowRight),dot(p,uShadowUp))/(2.*extent)+.5;
 float receiver=dot(p,uShadowRay)/(2.*uShadowScale.z)+.5-texel*.12/(2.*uShadowScale.z);
 vec2 px=uv*uShadowScale.w-.5,origin=(floor(px)+.5)/uShadowScale.w,offset=vec2(1./uShadowScale.w,0.);
 vec2 f=fract(px);f=f*f*(3.-2.*f);
 vec4 lit=step(vec4(receiver),vec4(shadowFetch(origin,cascade),shadowFetch(origin+offset,cascade),shadowFetch(origin+offset.yx,cascade),shadowFetch(origin+offset.xx,cascade)));
 return mix(mix(lit.x,lit.y,f.x),mix(lit.z,lit.w,f.x),f.y);
}
float groveShadow(vec3 relative,vec3 n){
 if(uLocalShadowQuality==0)return 1.;
 if(uShadowScale.x>=.12)return structureShadow(relative,n);
 vec3 p=relative-uShadowCentre[0],q=relative-uShadowCentre[1];
 float a=max(abs(dot(p,uShadowRight)),abs(dot(p,uShadowUp)))/uShadowScale.x,b=max(abs(dot(q,uShadowRight)),abs(dot(q,uShadowUp)))/uShadowScale.y;
 if(b>=1.)return 1.;
 float shade=a<1.?groveCascade(relative,n,0):1.;
 if(a>.86)shade=mix(shade,groveCascade(relative,n,1),smoothstep(.86,1.,a));
 return mix(shade,1.,smoothstep(.88,1.,b));
}
// Local metres retain bark and fallen-leaf scale on an AU-sized shell after a rebase.
vec3 jungleFinish(vec3 albedo,vec3 delta,float material,float footprint){
 vec3 m=uAnchor[9]+delta*1000.;
 float close=1.-smoothstep(.00012,.00065,footprint);
 if(material== -16.){
  float height=-dot(uN,delta)*1000.;
  vec3 bark=m+uN*(height*.96);
  float warp=tnoise(bark+vec3(11.,23.,3.));
  float fissure=1.-smoothstep(.06,.22,abs(tnoise(bark*4.+warp*1.65)-.47));
  float fine=tnoise(bark*16.+warp*2.);
  return albedo*(1.+(.13*(warp-.5)-.48*fissure+.20*(fine-.5))*close);
 }
 if(material== -17.){
  float scale=1.-smoothstep(.00012,.0009,footprint);
  float leaf=tnoise(m*4.),spray=tnoise(m+vec3(11.,2.,7.));
  return albedo*vec3(1.+.18*(spray-.5),1.,.94)*(1.+scale*(.33*(spray-.5)+.44*(leaf-.5)));
 }
 // A curled fallen leaf casts a narrow dark edge across patches of moist litter.
 vec3 up=abs(uN);vec2 uv=(up.x>up.y&&up.x>up.z)?m.yz:(up.y>up.z?m.xz:m.xy);
 vec2 cell=floor(uv*4.),p=fract(uv*4.)-.5;
 float seed=thash(vec3(cell,7.)),angle=6.28318*seed;
 p-=vec2(seed-.5,thash(vec3(cell,17.))-.5)*.30;
 vec2 d=vec2(dot(p,vec2(cos(angle),sin(angle))),dot(p,vec2(-sin(angle),cos(angle))));
 float taper=max(0.,1.-abs(d.x)*4.);
 float leaf=(1.-smoothstep(.045,.09,abs(d.y-.045*sin(8.*d.x))/max(.001,taper)))*step(abs(d.x),.25);
 float litter=smoothstep(.32,.71,tnoise(uAnchor[8]+delta*100.));
 vec3 soil=mix(albedo*.81,vec3(.088,.063,.030),litter*.74);
 return mix(albedo,mix(soil,vec3(.17+.09*seed,.115+.035*seed,.046),leaf*litter*.88),close);
}
// Province heights already meet the shell at 320 km. Keep one opaque depth
// owner through the material blend; stippled holes expose a different depth
// and break both collision agreement and the weather's receiving surface.
void main(){float distanceKm=length(vRelative);if(uDetailFeature>0.){float coverage=smoothstep(.45,1.2,uDetailFeature*uPixelFocal/max(.00001,distanceKm));if(fract(dot(gl_FragCoord.xy,vec2(.754877666,.569840296)))>coverage)discard;}gl_FragDepth=clamp(log2(1.+distanceKm)/log2(1.+4.*uRadius),0.,1.);if(uMode==2){fragColor=vec4(0.,.75,0.,1.);return;}if(uMode==4||uMode==5){fragColor=vec4(0,0,0,1);return;}vec3 n=normalize(vNormal);if(dot(n,vRelative)>0.)n=-n;vec3 q=normalize(camera()+vRelative/uRadius),delta=vRelative-uN*(uH*uRadius),col=vAlbedo;
 if(vMaterial==-19.)col.b=.053-.012*clamp((.132-col.r)/.062,0.,1.);
 if(vMaterial>=20.){int id=int(vMaterial)-20;if(uTextureDetail==1&&uHeroReady[id]>.001){vec3 tri=pow(abs(vLocalNormal),vec3(8.));tri/=max(.00001,tri.x+tri.y+tri.z);col=mix(col,sampleSurface(uHeroTex,float(id),vLocal/2.5,tri,dFdx(vLocal)/2.5,dFdy(vLocal)/2.5,false),uHeroReady[id]);}}
 else if(vMaterial== -4.){float fw=max(length(dFdx(vLocal)),length(dFdy(vLocal)));vec3 weights=pow(abs(vLocalNormal),vec3(8.));weights/=max(.00001,weights.x+weights.y+weights.z);float seams=weights.x*panelLine(vLocal.yz/.12,fw/.12)+weights.y*panelLine(vLocal.xz/.12,fw/.12)+weights.z*panelLine(vLocal.xy/.12,fw/.12);col*=.72+.48*noise(vLocal*2.);col*=1.-seams*.55;float fine=weights.x*panelLine(vLocal.yz/.008,fw/.008)+weights.y*panelLine(vLocal.xz/.008,fw/.008)+weights.z*panelLine(vLocal.xy/.008,fw/.008);col*=1.-fine*.2;}
 else if(vMaterial>=13.&&vMaterial<=14.&&uMaterialPlate>=0){vec2 uv=uShadeUVAnchor[uMaterialPlate]+vec2(dot(vRelative,uShadeUVRight[uMaterialPlate]),dot(vRelative,uShadeUVUp[uMaterialPlate]))/1.2;int layer=int(vMaterial)-10;
  vec2 gx=dFdx(uv),gy=dFdy(uv);col=shadeSkinGrad(uv,layer,distanceKm,gx,gy);
  col=fracturedShadeSkin(col,vRelative,uMaterialPlate,layer,shadeFilterWidth(uv,gx,gy)*1.2);}
 else if(vMaterial>=13.&&uWorldTexturesReady==1&&uTextureDetail==1){vec3 tri=pow(abs(vLocalNormal),vec3(8.));tri/=max(.00001,tri.x+tri.y+tri.z);int layer=vMaterial==15.?4:int(vMaterial)-10;col=mix(col,sampleSurface(uEngineering,float(layer),vLocal/6.,tri,dFdx(vLocal)/6.,dFdy(vLocal)/6.,false),uEngineeringReady[layer]);}
 else if(vMaterial>=0.&&!(uConnectedGround==1&&vMaterial<10.)){float footprint=max(length(dFdx(delta)),length(dFdy(delta)));col=worldDetail(int(vMaterial),q,delta,footprint,distanceKm);if(uPackEnabled==1)col=packMaterial(col,delta,footprint);if(vMaterial<10.&&distanceKm<.12&&uPackEnabled==0)col=mix(col,fieldGround(int(vMaterial),vLocal,footprint),1.-smoothstep(.05,.12,distanceKm));}
 // Evaluate the geographic material once for all transition owners. Repeating
 // this large graph in three branches needlessly multiplies cold compilation.
 float geographicBlend=uConnectedGround==1&&vMaterial>=0.&&vMaterial<10.?1.:0.;
 if(vMaterial==-19.)geographicBlend=vAlbedo.b;
 if(uGroundPatchRadius>0.&&vMaterial>=0.&&vMaterial<20.)geographicBlend=smoothstep(uGroundPatchRadius*.733333333,uGroundPatchRadius,max(abs(vLocal.x),abs(vLocal.z)));
 if(vMaterial== -5.){float broad=noise(vLocal*.018)*.7+noise(vLocal*.061)*.3,groves=noise(vLocal*.9)*.6+noise(vLocal*2.7)*.4;col*=mix(.60,1.75,smoothstep(.30,.76,broad))*(.75+.5*groves);geographicBlend=smoothstep(250.,319.5,max(abs(vLocal.x),abs(vLocal.z)));if(geographicBlend<=.001)geographicBlend=0.;}
 if(geographicBlend>0.){float footprint=max(length(dFdx(delta)),length(dFdy(delta)));vec3 ground=surfaceMaterial(q,delta,footprint,distanceKm);col=mix(col,installedBiomeMaterial(ground,q,delta,footprint/uRadius,distanceKm),geographicBlend);}
 if(uTextureDetail==1 && distanceKm<1.5 && (vMaterial== -16. || vMaterial== -17. || (vMaterial==1. && uConnectedGround==1))){
  float plantPixel=max(length(dFdx(delta)),length(dFdy(delta)));
  if(plantPixel<.001)col=jungleFinish(col,delta,vMaterial,plantPixel);
 }
 if(vMaterial== -5.&&uPackEnabled==1){float footprint=max(length(dFdx(delta)),length(dFdy(delta)));col=packMaterial(col,delta,footprint);}
 if(vMaterial== -5.&&distanceKm<.12&&uPackEnabled==0){float footprint=max(length(dFdx(vLocal)),length(dFdy(vLocal)));col=mix(col,fieldGround(int(worldRegion(q).x),vLocal,footprint),1.-smoothstep(.05,.12,distanceKm));}
 if(vMaterial== -7.){float fw=max(length(dFdx(vLocal)),length(dFdy(vLocal))),radial=length(vLocal.xz);float joint=constructionRib(radial,.012,fw);col*=1.-joint*.12;col*=.94+.12*noise(vLocal*320.);}
 if(vMaterial== -3.){vec3 p=vec3(dot(vRelative,uMaterialX),dot(vRelative,uMaterialY),dot(vRelative,uMaterialZ))+uMaterialOffset;float fw=max(length(dFdx(p)),length(dFdy(p)));
  float ribs=constructionRib(p.x,.18,fw),seams=constructionRib(p.y,.065,fw);
  float grain=noise(p*vec3(1.8,5.,1.8))*.6+noise(p*vec3(12.,2.,12.))*.4;col*=.76+.46*grain;
  col*=1.-ribs*.25-seams*.15;
  float veins=pow(1.-abs(noise(p*vec3(3.,.4,3.))*2.-1.),12.);col=mix(col,col*vec3(1.22,.98,.76),veins*.26);
  if(uWorldTexturesReady==1&&uTextureDetail==1){vec2 uv=p.xy/1.2;vec3 tex=stochasticTile(uEngineering,uv,2.,dFdx(uv),dFdy(uv));col*=mix(vec3(1.),clamp(tex/vec3(.071,.075,.075),vec3(.65),vec3(1.45)),.25*uEngineeringReady[2]*(1.-smoothstep(.05,.20,fw)));}
  // Carry the matching ground deposit over the first forty metres of the lip,
  // then reveal the existing exposed structural strata. Rationalized radial
  // depth avoids subtracting two AU-sized floats and follows the curved wall.
  float radial=2.*dot(uN,delta)+dot(delta,delta)/uRadius;
  float depth=max(0.,radial/(sqrt(max(0.,1.+radial/uRadius))+1.));
  float lip=1.-smoothstep(0.,.04,depth);
  if(lip>.001){vec3 r=worldRegion(q),edge=woundDetail(int(r.x),q,delta,fw,distanceKm);if(r.z>.001&&r.x!=r.y)edge=mix(edge,woundDetail(int(r.y),q,delta,fw,distanceKm),r.z);col=mix(col,edge,lip);}
 }

 float micro=noise(vLocal*400.)*.6+noise(vLocal*1700.)*.4,footprint=max(length(dFdx(vLocal)),length(dFdy(vLocal)));if(uStructureMaterial==0)col*=mix(1.,.90+.20*micro,1.-smoothstep(.001,.005,footprint));
 if(uMeadowMaterialRevision>=2&&(vMaterial== -5.||(vMaterial>=0.&&vMaterial<10.)))n=meadowGroundNormal(n,delta);
 // The botanical mesh supplies folded leaf UVs and each limb's own growth axis.
 float groveFresnel=0.,waterWave=0.;
 if(vMaterial==-20.||vMaterial==-18.){
  float a=(mod(vEmission,128.)/127.-.5)*6.2831853,b=(floor(vEmission/128.)/127.-.5)*3.14159;
  vec3 axis=vec3(cos(a)*cos(b),sin(b),sin(a)*cos(b));
  vec3 across=normalize(cross(axis,abs(axis.y)>.94?vec3(1,0,0):vec3(0,1,0)));vec3 binormal=cross(axis,across);
  vec3 m=vLocal*1000.;vec3 coords=vec3(dot(m,across),dot(m,binormal),dot(m,axis));
  float fade=1.-smoothstep(.00015,.0012,footprint);
  float winding=tnoise(coords*vec3(1.8,1.8,.46));float fibre=tnoise(coords*vec3(16.,16.,1.7)+2.*winding);
  float fine=tnoise(coords*vec3(47.,47.,6.)+winding);float fissure=smoothstep(.38,.64,fibre);
  col*=.80+.25*winding+fade*(.26*fissure+.13*fine-.12);
  if(vMaterial==-18.)col=mix(col,vec3(.31,.194,.086)*(.81+.32*fibre),.45);
  n=normalize(n+.13*fade*(fibre-.48)*normalize(cross(n,abs(n.y)>.88?vec3(1,0,0):vec3(0,1,0))));
 }else if(vMaterial==-19.){
  vec3 m=vLocal*1000.;float coarse=tnoise(m*2.1),fine=tnoise(m*22.);
  col=mix(jungleFinish(col,delta,-19.,footprint)*(.74+.36*coarse+.12*fine),col,vAlbedo.b);
  n=normalize(n+.12*(1.-vAlbedo.b)*(fine-.5)*normalize(cross(n,vec3(.23,.42,.76))));
 }else if(vMaterial==-21.){
  float t=vAlbedo.r,v=(vAlbedo.g-.5)*2.,age=vAlbedo.b;
  float vein=abs(fract(t*10.5-abs(v)*1.75+.16*sin(t*12.))-.5);
  float detail=1.-smoothstep(.008,.055,fwidth(t));
  float rib=(1.-smoothstep(.015,.055+fwidth(v),abs(v)))*detail;
  float ribs=(1.-smoothstep(.035,.14+fwidth(vein),vein))*detail;
  col=mix(vec3(.029,.132,.061),vec3(.158,.304,.074),age);
  col*=.82+.21*(1.-abs(v))+.12*sin(3.8*t)+.055*ribs;
  col=mix(col,vec3(.245,.345,.115),rib*.68+ribs*.09);
  col=mix(col,vec3(.29,.19,.065),smoothstep(.81,1.,age)*smoothstep(.68,1.,abs(v))*.65);
  n=normalize(n+.07*detail*sin(6.2831853*(t*10.5-abs(v)*1.75))*normalize(cross(n,vec3(.41,.29,.72))));
 }else if(vMaterial==-22.){
  vec2 uv=vAlbedo.rg;float r=length(uv);float travel=mod(uGroveTime,3.2)-.92-sqrt(2.*vEmission/9.81);
  float wave=r-1.85*max(travel,0.);float envelope=step(0.,travel)*exp(-8.*abs(wave)-.70*travel);
  waterWave=envelope*cos(wave*24.);vec2 ripple=uv/max(.12,r)*waterWave*.17;
  vec3 tx=normalize(cross(n,abs(n.y)>.9?vec3(1,0,0):vec3(0,1,0))),tz=cross(n,tx);
  n=normalize(n+tx*(ripple.x+.014*sin(uv.y*4.+uGroveTime))+tz*(ripple.y+.012*cos(uv.x*3.-uGroveTime)));
     vec2 warped=uv+vec2(.021*sin(uv.y*5.+uGroveTime),.018*sin(uv.x*5.-uGroveTime))+.07*ripple;
   vec2 tile=warped*4.6,cell=floor(tile);
   float seed=thash(vec3(cell,13.)),other=thash(vec3(cell,23.));
   vec2 p=fract(tile)-vec2(.27+.45*seed,.29+.40*other);
   p=mat2(seed,1.-seed,seed-1.,seed)*p;
   float stone=(1.-smoothstep(.12,.23,length(p*vec2(1.1,1.6))))*smoothstep(.52,.83,other);
   float shallows=smoothstep(.42,1.05,length(uv/vec2(3.75,3.05)));
   float sand=tnoise(vec3(warped*11.,1.))*.48+.35*tnoise(vec3(warped*29.,3.));
   vec3 bed=mix(vec3(.066,.058,.033)+sand*vec3(.084,.065,.035),vec3(.15,.145,.113)*(.64+.56*seed),stone);
   col=mix(vec3(.024,.074,.061),bed,.19+.74*shallows);groveFresnel=pow(1.-clamp(dot(n,-normalize(vRelative)),0.,1.),3.);
 }else if(vMaterial==-23.)col*=.68+.34*tnoise(vLocal*8300.);
 else if(vMaterial==-24.&&mod(uGroveTime,3.2)>=.92+sqrt(2.*vEmission/9.81))discard;
 vec3 light=-q;float cosine=max(0.,dot(n,light)),shadow=groveShadow(vRelative,n);vec3 view=-normalize(vRelative),halfway=normalize(light+view);float spec=pow(max(0.,dot(n,halfway)),32.)*.018;if(uPackEnabled==1&&(vMaterial== -5.||(vMaterial>=0.&&vMaterial<10.)))spec=0.;
 if(vMaterial== -8.){float rim=pow(1.-max(0.,dot(n,view)),3.);spec=pow(max(0.,dot(n,halfway)),60.)*.65+rim*.055;}
 vec3 radiance=col*(uSiteFill*(.45+.55*max(0.,dot(n,-uN)))+uSiteLight*uLuminosity/max(.01,dot(camera()+vRelative/uRadius,camera()+vRelative/uRadius))*cosine*shadow)+vec3(spec*uSiteLight*shadow)+col*(vMaterial<=-18.?0.:vEmission);
 // Direct light transmits through a crown and reflects from foliage onto its trunk.
 // Weight both by daylight so the same tree still darkens under a passing Shade.
 if(vMaterial==-21.)radiance+=col*vec3(.14,.34,.12)*uSiteLight*(.38+.62*(1.-cosine));
 if(vMaterial==-20.||vMaterial==-18.||vMaterial==-19.)radiance+=col*uSiteLight*.045*(vMaterial==-19.?1.-vAlbedo.b:1.);
 if(vMaterial==-22.){
  vec3 reflected=reflect(-view,n);
  float skylight=.22+.78*pow(.5+.5*dot(reflected,normalize(vec3(.45,.82,.35))),5.);
  radiance=mix(radiance,vec3(.22,.37,.40)*(.25+.75*uSiteLight)*skylight,.11+.84*groveFresnel);
  radiance+=vec3(.065,.11,.12)*max(0.,waterWave)*(.35+.65*uSiteLight)+vec3(.25)*pow(max(0.,dot(n,halfway)),140.)*uSiteLight;
 }
 if(vMaterial==-24.)radiance=mix(vec3(.060,.16,.17),vec3(.72,.85,.79),.25+.75*pow(1.-abs(dot(n,view)),2.))*(.38+.62*uSiteLight);
 if(vMaterial== -17.)radiance+=col*vec3(.18,.27,.11)*uSiteLight*(1.-.55*cosine)*(.48+.52*shadow);
 if(vMaterial== -16.)radiance+=col*vec3(.085,.105,.055)*uSiteLight;
 if(uMeadowMaterialRevision>=2&&(vMaterial== -5.||(vMaterial>=0.&&vMaterial<10.))){radiance=meadowGroundLighting(radiance,delta,uSiteLight*uLuminosity/max(.01,dot(camera()+vRelative/uRadius,camera()+vRelative/uRadius))*cosine*shadow,uSiteFill*(.45+.55*max(0.,dot(n,-uN))));radiance+=vec3(meadowGroundSpec(delta,n,view,uSiteLight*uLuminosity*shadow));}
 if(vMaterial== -6.&&(uPackEnabled==0||distanceKm<20.)){float fresnel=pow(1.-max(0.,dot(n,view)),5.);float ripple=noise(vLocal*18.)*.6+noise(vLocal*57.)*.4;vec3 reflected=mix(vec3(.11,.19,.19),uSiteFill*2.,.45);radiance=mix(radiance,reflected,.18+.65*fresnel)+vec3(pow(max(0.,dot(n,halfway)),180.)*.16*uSiteLight*shadow)*( .65+.35*ripple);}
 if(uStructureMaterial==1&&uRichMaterials==1){
  vec3 p=vec3(dot(vRelative,uMaterialX),dot(vRelative,uMaterialY),dot(vRelative,uMaterialZ))+uMaterialOffset;
  vec3 tri=pow(abs(vec3(dot(n,uMaterialX),dot(n,uMaterialY),dot(n,uMaterialZ))),vec3(8.));tri/=max(.00001,tri.x+tri.y+tri.z);
  Finish finish=finishAt(n,vRelative,p,tri,vMaterial== -3.?2:3);
  if(vMaterial>=13.&&vMaterial<=14.&&uMaterialPlate>=0){vec2 uv=uShadeUVAnchor[uMaterialPlate]+vec2(dot(vRelative,uShadeUVRight[uMaterialPlate]),dot(vRelative,uShadeUVUp[uMaterialPlate]))/1.2;finish=shadeFinish(n,vRelative,uv,int(vMaterial)-10,uMaterialPlate);}
  float direct=uSiteLight*uLuminosity/max(.01,dot(camera()+vRelative/uRadius,camera()+vRelative/uRadius));
  radiance=finishLighting(col,finish,n,light,view,uSiteFill,direct*shadow)+col*vEmission;
 }
 if(uMode==1){float f=clamp(log(1.+distanceKm/uRadius*1e6)/log(2000001.),0.,1.);radiance=mix(vec3(.05,.6,.51),vec3(.25,.12,.45),f);}
 fragColor=vec4(uLinearOutput==1?clamp(radiance,vec3(0.),vec3(60000.)):tone(radiance),1.);}
`;
}
class GeometryRenderer{
 constructor(gl,prepared){this.gl=gl;this.meshes=new Map();this.work={allocatedBytes:0,uploadedBytes:0,synchronousUploads:0,synchronousUploadMs:0};
  this.main=prepared||program(gl,vertex,terrainFragment());
 }
 static async prepare(gl,isDisposed){
  const compiled=await program.prepare(gl,vertex,terrainFragment(),isDisposed);
  return new GeometryRenderer(gl,compiled);
 }
 allocate(mesh){this.work.allocatedBytes+=mesh.vertices.byteLength;const gl=this.gl,vao=gl.createVertexArray(),buffer=gl.createBuffer();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices.byteLength,gl.STATIC_DRAW);for(const [loc,size,offset]of[[0,3,0],[1,3,3],[2,3,6],[3,1,9],[4,1,10]]){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,44,offset*4);}gl.bindVertexArray(null);const result={vao,buffer,offset:0};this.meshes.set(mesh,result);return result;}
 stage(mesh,budget=4){const gl=this.gl,start=performance.now(),record=this.meshes.get(mesh)||this.allocate(mesh);gl.bindBuffer(gl.ARRAY_BUFFER,record.buffer);while(record.offset<mesh.vertices.byteLength){const end=Math.min(mesh.vertices.byteLength,record.offset+65536);gl.bufferSubData(gl.ARRAY_BUFFER,record.offset,new Uint8Array(mesh.vertices.buffer,mesh.vertices.byteOffset+record.offset,end-record.offset));this.work.uploadedBytes+=end-record.offset;record.offset=end;if(performance.now()-start>=budget)break;}return record.offset===mesh.vertices.byteLength;}
 upload(mesh){const record=this.meshes.get(mesh);if(record&&record.offset===mesh.vertices.byteLength)return record;const start=performance.now();this.stage(mesh,Infinity);this.work.synchronousUploads++;this.work.synchronousUploadMs+=performance.now()-start;return this.meshes.get(mesh);}
 draw(s,renderer,linear,width,height){const groups=s.geometryDetail&&s.layoutVersion===2&&s.collection&&s.projection!=='panorama'?SphereSites.geometry(s):[],gl=this.gl;
  // Release retired chunks even when the camera leaves the detail region entirely.
  for(const [m,b]of this.meshes)if(!groups.includes(m)&&!window.SphereEdgeStreaming?.has(m)&&!window.SphereWatershed?.has(m)&&!window.SphereGround?.has(m)){gl.deleteVertexArray(b.vao);gl.deleteBuffer(b.buffer);this.meshes.delete(m);}
  if(!groups.length)return;
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.disable(gl.CULL_FACE);
  gl.viewport(0,0,width,height);gl.useProgram(this.main.p);
  const u=this.main.u,f=(k,v)=>gl.uniform1f(u[k],v),i=(k,v)=>gl.uniform1i(u[k],v),v=(k,a)=>gl.uniform3fv(u[k],a),n=M.norm(s.position),b=M.basis(s.forward,s.up);
  v('uN',n);v('uForward',b.f);v('uRight',b.r);v('uUp',b.u);f('uH',(s.radius-M.length(s.position))/s.radius);f('uRadius',s.radius);f('uFov',M.radians(s.fov));f('uLuminosity',s.luminosity*(M.AU/s.radius)**2);f('uExposure',s.exposure);f('uSeed',s.seed);gl.uniform2f(u.uResolution,width,height);i('uLinearOutput',linear?1:0);i('uTextureDetail',s.textureDetail?1:0);i('uSurfaceRelief',s.surfaceRelief?1:0);i('uMode',s.viewMode==='objectid'?2:s.viewMode==='distance'?1:0);
  // Uniforms belong to each program. The shell's biome/era bindings do not
  // carry over to this mesh pass: an unset override is zero (river garden),
  // which painted every field-patch border with that same unrelated material.
  i('uBiomeOverride',s.biome??-1);i('uGrid',+s.grid);
  SphereCollection.upload(gl,u,s,[0,0,0]); // Mesh lighting uses uSiteLight/uSiteFill below.
  gl.uniform3fv(u['uAnchor[0]'],[1000000,100000,10000,1000,100,10,1,.1,.01,.001].flatMap(scale=>n.map(x=>((x*s.radius/scale)%256+256)%256)));v('uHeroAnchor',SphereBiomes.heroAnchors(n,s.radius));gl.uniform3fv(u['uBiomeAnchor[0]'],SphereBiomes.anchors(n,s.radius));renderer.biomes?.bindFrame(u);renderer.heroes?.bindFrame(u);renderer.worldTextures?.bind(u);SphereWorld.upload(gl,u,s);
  globalThis.SphereVioletForest?.bindFork?.(gl,u,s,n);
  gl.uniform1f(u.uGroveTime,s.groveTime??s.time??0);
  renderer.woundTextures?.bind(u,true);renderer.finishes.bind(u,s);renderer.localShadows.bind(u,s);renderer.meadowGround?.bind(u,s);
  if(u.uInstalledBiomes)gl.uniform1i(u.uInstalledBiomes,5);
  const lights=new Map(),lightSources=new Map(),lightKeys=new Map();
  // Keep each shared Wound/Shade sample at its original resident origin even
  // when that first section is outside the camera. Culling cannot move light.
  for(const mesh of groups){const point=M.add(mesh.origin,M.mul(mesh.basis[1],.01)),key=mesh.plate?'shade-'+mesh.plate.id:mesh.name.startsWith('Wound')?'rim':point.join(',');lightKeys.set(mesh,key);if(!lightSources.has(key))lightSources.set(key,point);}
  let triangles=0,drawn=0;
  const drawGroups=()=>{for(const mesh of groups){if(this.culling!==false&&!visible(mesh,s,b,width/height))continue;drawn++;const buffer=this.upload(mesh);gl.bindVertexArray(buffer.vao);gl.uniform3fv(u.uOriginRelative,M.sub(mesh.origin,s.position));gl.uniform3fv(u.uMeshX,mesh.basis[0]);gl.uniform3fv(u.uMeshY,mesh.basis[1]);gl.uniform3fv(u.uMeshZ,mesh.basis[2]);gl.uniform1i(u.uStructureMaterial,mesh.plate||mesh.name.startsWith('Wound')?1:0);
   const lightKey=lightKeys.get(mesh);
   if(!lights.has(lightKey))lights.set(lightKey,SphereCollection.visibility(lightSources.get(lightKey),s,s.stationSamples||64,mesh.plate?.id??-1));const direct=lights.get(lightKey);
   gl.uniform1i(u.uConnectedGround,mesh.chunk?1:0);gl.uniform1f(u.uGroundPatchRadius,mesh.ground&&!mesh.chunk?SphereSites.SITE_RADIUS:0);gl.uniform1f(u.uDetailFeature,mesh.detailFeature||0);gl.uniform1f(u.uPixelFocal,SphereEdges.focal(s));const materialFrame=mesh.materialFrame||(mesh.plate?[mesh.plate.right,mesh.plate.normal,mesh.plate.up]:mesh.basis);gl.uniform3fv(u.uMaterialOffset,materialFrame.map(b=>((M.dot(s.position,b)%76.8)+76.8)%76.8));gl.uniform3fv(u.uMaterialX,materialFrame[0]);gl.uniform3fv(u.uMaterialY,materialFrame[1]);gl.uniform3fv(u.uMaterialZ,materialFrame[2]);gl.uniform1i(u.uMaterialPlate,mesh.plate?SphereCollection.plates(s).findIndex(p=>p.id===mesh.plate.id):-1);
   gl.uniform1f(u.uSiteLight,direct);gl.uniform3fv(u.uSiteFill,renderer.frameFill.map(v=>v*(s.siteId.startsWith('exterior-')?.375:1)));gl.drawArrays(gl.TRIANGLES,0,mesh.count);triangles+=mesh.count/3;}};
  if(u.uInstalledBiomes && renderer.biomeOverview?.programFor(s))renderer.biomeOverview.withFrame(s,u,drawGroups);else drawGroups();
  gl.bindVertexArray(null);gl.activeTexture(gl.TEXTURE0);renderer.renderInfo.geometry={groups:drawn,residentGroups:groups.length,culledGroups:groups.length-drawn,lightSamples:lights.size,triangles,localShadow:renderer.localShadows.quality>0,materials:s.richMaterials!==false&&groups.some(m=>m.plate||m.name.startsWith('Wound'))?'roughness / metalness / normal':'simple'};
 }
 dispose(){const gl=this.gl;for(const b of this.meshes.values()){gl.deleteVertexArray(b.vao);gl.deleteBuffer(b.buffer);}this.meshes.clear();gl.deleteProgram(this.main.p);}
}
window.SphereGeometryVisible=visible;window.SphereGeometryRenderer=GeometryRenderer;window.SphereGLProgram=program;
})();
