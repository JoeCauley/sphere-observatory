(() => {
'use strict';
const env=SphereInstancedEnvironment, M=SphereMath, tau=2*Math.PI;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const add=(a,b)=>a.map((n,i)=>n+b[i]), sub=(a,b)=>a.map((n,i)=>n-b[i]), mul=(a,b)=>a.map(n=>n*b);
const along=(p,a,r,h=0,w=0)=>[p[0]+Math.cos(a)*r-Math.sin(a)*w,p[1]+h,p[2]+Math.sin(a)*r+Math.cos(a)*w];
function hash(x,z,n){
  let v=Math.imul(x,374761393)^Math.imul(z,668265263)^Math.imul(n+713,1274126177);
  v=Math.imul(v^(v>>>13),1274126177);return ((v^(v>>>16))>>>0)/4294967296;
}
function noise(x,z,s){
  const i=Math.floor(x),j=Math.floor(z),a=x-i,b=z-j,u=a*a*(3-2*a),v=b*b*(3-2*b);
  return mix(mix(hash(i,j,s),hash(i+1,j,s),u),mix(hash(i,j+1,s),hash(i+1,j+1,s),u),v);
}
function shape(id){
  const vertices=[],indices=[];
  function triangle(a,b,c,leaf=false) {
    const dir=M.cross(sub(b,a),sub(c,a)),length=Math.hypot(...dir);
    if(length<1e-10)return;
    let normal=mul(dir,1/length);if(leaf&&normal[1]<0)normal=mul(normal,-1);
    const i=vertices.length/6;for(const p of [a,b,c])vertices.push(...p,...normal);indices.push(i,i+1,i+2);
  }
  function stick(a,b,rad,endRad=rad*.7){
    const u=M.norm(sub(b,a)),f=M.norm(M.cross(u,Math.abs(u[1])>.88?[1,0,0]:[0,1,0])),g=M.cross(u,f);
    const edge=(p,r,i)=>add(p,add(mul(f,r*Math.cos(i*tau/3)),mul(g,r*Math.sin(i*tau/3))));
    for(let i=0;i<3;i++){const A=edge(a,rad,i),B=edge(a,rad,i+1),C=edge(b,endRad,i+1),D=edge(b,endRad,i);triangle(A,B,C);triangle(A,C,D);}
  }
  function leaf(p,a,len,width,lift,drop,form='point'){
    const lobe=form==='ivy';
    const contour=lobe?[[.10,-.68],[.24,-1],[.33,-.54],[.64,-.7],[.62,-.29],[1,0],[.62,.29],[.64,.7],[.33,.54],[.24,1],[.10,.68],[0,0]]:
                        [[0,0],[.25,-.72],[.55,-1],[.84,-.48],[1,0],[.84,.48],[.55,1],[.25,.72]];
    const point=(u,v,crease=0)=>along(p,a,len*u,lift*u+Math.sin(Math.PI*u)*len*.08-drop*u*u+.035*width*v+crease,width*v);
    const mid=point(.42,0,.18*width);
    for(let n=0;n<contour.length;n++)triangle(mid,point(...contour[n]),point(...contour[(n+1)%contour.length]),true);
  }
  function finish(){return env.createPrototype({id,vertices,indices,wind:true});}
  return {stick,leaf,finish};
}
function fern(variant){
  const b=shape('jungle-fern-'+variant),ground=[0,.006,0];
  for(let j=0;j<5;j++){
    const a=j*2.39996+variant*.68,len=.68+.54*hash(j,variant,9),h=.35+.53*hash(variant,j,11);
    const at=t=>along(ground,a,len*t,h*(1.52*t-.97*t*t),.09*t*t*Math.sin(j));
    for(let k=1;k<=5;k++)b.stick(at((k-1)/5),at(k/5),.0085*(1-.7*(k-1)/5));
    for(let k=0;k<6;k++){
      const t=.15+.137*k,span=len*(.12+.17*Math.sin(Math.PI*t))*(1-.62*t);
      for(const hand of [-1,1])b.leaf(at(t+hand*.011),a+hand*(1.21-.43*t),span,span*(.105+.045*variant),span*.22,span*.07);
    }
  }
  return b.finish();
}
function shrub(variant){
  const b=shape('jungle-shrub-'+variant);
  for(let j=0;j<4;j++){
    const a=j*2.39996+variant*.41,r=.29+.19*hash(j,variant,2),h=.53+.60*hash(j,variant,6);
    const at=t=>along([0,.002,0],a,r*t*t,h*t);
    for(let k=1;k<=3;k++)b.stick(at((k-1)/3),at(k/3),.014*(1-(k-1)*.22));
    for(let k=0;k<6;k++){
      const t=.20+.145*k,side=k%2?1:-1,ang=a+side*(.54+.91*hash(j,k,variant)),len=.19+.19*hash(k,j,variant+15);
      const joint=at(t),base=along(joint,ang,.072,.037);
      b.stick(joint,base,.0048);b.leaf(base,ang,len,len*(.23+.04*variant),.105+.12*hash(k,variant,22),.18+.06*hash(j,k,72));
    }
  }
  return b.finish();
}
function runner(variant){
  const b=shape('jungle-ground-vine-'+variant);
  for(let j=0;j<3;j++){
    const a=j*2.39996+variant*.9+.43*hash(j,variant,13),reach=1.15+1.40*hash(j,variant,19);
    const at=t=>along([0,.018,0],a,reach*t,.023*Math.sin(Math.PI*t),.13*Math.sin(t*8+j)*t);
    for(let k=1;k<=8;k++)b.stick(at((k-1)/8),at(k/8),.006);
    for(let k=1;k<15;k++){
      const t=k/15,side=k%2?1:-1,ang=a+side*(.97+.36*hash(k,j,13)),len=.13+.16*hash(j,k,variant+9);
      const root=at(t),base=along(root,ang,.09+.08*hash(j,k,42),.055+.055*hash(k,variant,45));
      b.stick(root,base,.004);b.leaf(base,ang,len,len*(.54+.07*variant),.014,.027,'ivy');
    }
  }
  return b.finish();
}

// A 16 m occurrence cell owns each stem once. The camera only selects resident cells.
const prototypes=[fern(0),fern(1),shrub(0),shrub(1),runner(0),runner(1)];
const cellM=16;
function gardenCell(state,frame,stand,map,i,j){
  const g=stand.network,instances=[],salt=g.seed|0,mid=map.plane((i+.5)*cellM,(j+.5)*cellM);
  const patch={id:g.id+'/'+i+'/'+j,center:[mid[0],SphereGround.height(state,frame,...mid),mid[1]],radius:.017,instances};
  for(let k=0;k<34;k++){
    const random=n=>hash(i*43+k,j,salt+n),x=(i+random(1))*cellM,z=(j+random(2))*cellM;
    const dist=SphereJungleSoil.corridor(stand,x,z);
    if(dist>172)continue;
    const [pu,pv]=SphereJungleSoil.poolCoordinates(g,x,z),rho=Math.hypot(pu/3.75,pv/3.05);
    if(rho<1.10)continue;
    const mo= noise(x*.096,z*.096,31+salt),light=noise(x*.057+2,z*.057,17+salt);
    const kind=k%3,cover=(kind===0?.22+.64*mo:kind===1?.16+.61*light:.20+.52*(1-light))*(1-.71*smoothstep(80,172,dist));
    if(random(3)>cover)continue;
    const mat=kind===0?[.079,.190,.055]:kind===1?[.053,.133,.055]:[.085,.145,.057];
    const [a,b]=map.plane(x,z);if(!SphereGround.canPlant(state,frame,a,b,1.4))continue;
    const y=SphereGround.height(state,frame,a,b);
    const th=random(5)*tau,shade=.72+.50*random(6),size=(kind===0?.65:kind===1?.56:.70)+random(4)*(kind===0?1.38:1.05);
    const proto=prototypes[kind*2+(random(7)>.53?1:0)];
    instances.push(env.createInstance({prototypeId:proto.id,origin:[a,y+.000005,b],scale:.001*size,quaternion:[0,Math.sin(th*.5),0,Math.cos(th*.5)],colour:[...mat.map(v=>v*shade),1],phase:random(8),addressKey:patch.id+'/'+k,boundsRadius:.0026*size}));
  }
  return patch;
}
const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
let resident=null;
function clear(){resident=null;}
function garden(state,stand){
  if(!stand?.network||!state.siteAnchor)return null;
  const anchor=state.terrainAnchor||state.siteAnchor,signature=stand.id+'/'+anchor.join('/');
  if(!resident||resident.signature!==signature){
    const frame=SphereGround.frame(state),map=SphereCanopyGeometry.projection(frame,state,stand);
    resident={signature,frame,map,cells:new Map(),model:{coordinateSpace:'relative',frameBasis:frame.basis,prototypes,options:{batch:true,dither:false},patches:[]}};
  }
  const {frame,map,model,cells}=resident,cam=frame.local(state.position),[x,z]=map.inverse(cam[0],cam[2]);
  if(cam[1]>.20||SphereJungleSoil.corridor(stand,x,z)>218){clear();return null;}
  const i0=Math.floor(x/cellM),j0=Math.floor(z/cellM),id=i0+'/'+j0;
  if(id!==resident.id){
    const next=new Map();
    for(let j=j0-3;j<=j0+3;j++)for(let i=i0-3;i<=i0+3;i++){
      const key=i+'/'+j;next.set(key,cells.get(key)||gardenCell(state,frame,stand,map,i,j));
    }
    resident.cells=next;resident.id=id;model.patches=[...next.values()];
  }
  model.cameraLocal=cam;model.windTime=state.groveTime??state.time;model.windStrength=.032;
  return model;
}
window.SphereGrovePlants={garden,clear};
})();