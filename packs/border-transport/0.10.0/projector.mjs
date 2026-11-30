import {stationHash,roofSlabM} from './district.mjs';

const basisCache=new WeakMap();
const steel=[.16,.22,.23],nickel=[.50,.58,.56],bus=[.55,.25,.09],coolant=[.075,.28,.27];
const amber=[.78,.49,.13],black=[.055,.077,.085],ceramic=[.63,.65,.59];
const coordinates=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>{const n=Math.hypot(...v);return v.map(x=>x/n);};
export function commissioned(s){
  return s.address.plots[0]==='r10c0' && s.address.plots[1]==='r10c1' && [0,1].includes(s.address.bay);
}
export function projector(s) {
  if(basisCache.has(s))return basisCache.get(s);
  const seed=stationHash(s.address.key+'/projection'),span=s.widthM/2400+15+(seed%5);
  const x=s.routes[0].nearDoor[0]+76+(seed%13),y=s.roofM+roofSlabM,z=36;
  const h=39+span*.16,aperture=span*.61,reach=6000+s.widthM*.2;
  const heads=[-1,1].map(hand=>({hand,x:hand*span*.43,y:h,z:-1,aperture,reach,
    skew:hand*(.035+(seed%11)*.001),slope:.002+(seed%6)*.00017,spread:.33,thickness:4.0}));
  const lower=h-4.8,upper=h+3.6,run=(upper-lower)*2.4;
  const decks=[[-span*.65,span*.65,3,11,lower],[-4,4,11,11+run,lower,upper],
    [-span*.57,span*.57,11+run,18+run,upper]];
  const site={key:s.address.key+'/projection',x,y,z,span,heads,aperture,reach,lower,upper,run,decks};
  basisCache.set(s,site);return site;
}
export function landing(s,upper=false){
  const p=projector(s);
  return {eastM:s.address.chainageM+p.x+(upper?0:-p.span*.47),northM:p.z+(upper?14+p.run:7)-s.widthM/2,
    altitudeM:p.y+(upper?p.upper:p.lower)+1.7,yaw:upper?Math.PI:Math.PI*.54,pitch:upper?.13:.16,mode:'walk'};
}
export function deckHeight(p,x,z,feet,step=1){
  x-=p.x;z-=p.z;
  for(const [a,b,c,d,low,high] of p.decks){
    if(x<a||x>b||z<c||z>d)continue;
    const steps=high===undefined?1:Math.ceil((high-low)/.175);
    const tread=Math.min(steps,1+Math.floor(steps*(z-c)/(d-c)));
    const h=p.y+(high===undefined?low:low+(high-low)*tread/steps);
    if(h<=feet+step)return h;
  }
  return null;
}
function clip(loHi,d,v){
  if(Math.abs(v)<1e-10)return d>=0;
  const t=-d/v;
  if(v>0)loHi[0]=Math.max(loHi[0],t);else loHi[1]=Math.min(loHi[1],t);
  return loHi[1]>loHi[0];
}
// Intersect the sightline with both finite fan volumes. A solid terminates the ray.
export function contributions(p,eye,ray,maxDistance=1e12) {
  const weights=p.heads.map(h=>{
    const u=h.z-(eye[2]-p.z),du=-ray[2],l=eye[0]-p.x-h.x-u*h.skew,dl=ray[0]-du*h.skew;
    const v=eye[1]-p.y-h.y-h.slope*u,dv=ray[1]-h.slope*du,range=[0,maxDistance];
    if(dv<-.0001)return 0;
    const w=h.aperture+u*h.spread,dw=du*h.spread;
    if(![[u+36,du],[h.reach-u,-du],[w-l,dw-dl],[w+l,dw+dl],[v+h.thickness/2,dv],[h.thickness/2-v,-dv]]
        .every(([d,s])=>clip(range,d,s)))return 0;
    const mid=(range[0]+range[1])*.5,edge=Math.max(0,w+mid*dw-Math.abs(l+mid*dl));
    // Integrate a parabolic light profile across the field thickness. Grazing
    // rays that clip its face get weaker continuously as their chord shrinks.
    const profile=t=>Math.max(0,1-(2*(v+dv*t)/h.thickness)**2);
    const density=(profile(range[0])+4*profile(mid)+profile(range[1]))/6;
    return -Math.expm1(-(range[1]-range[0])*density*Math.min(1,edge/Math.max(3,h.aperture*.45))*2.4);
  });
  const sum=weights[0]+weights[1],coverage=1-(1-weights[0])*(1-weights[1]);
  return {heads:weights.map(w=>sum?w/sum*coverage:0),coverage};
}
export function meter(p,eye){
  const h=p.heads[1],target=[p.x+h.x,p.y+h.y+6,p.z-2];
  const aim=unit(target.map((value,i)=>value-eye[i]));
  return contributions(p,eye,aim,Math.hypot(...target.map((value,i)=>value-eye[i])));
}
export function projectorObstruction(p,a,b,r=.28){
  // A swept segment in station mesh space. Crossmembers over the public deck
  // are above headroom. Main load posts and enclosed optical cabinets are solid.
  const local=v=>[v[0]-p.x,v[1]-p.y,v[2]-p.z];
  const eye=local(a),end=local(b),d=end.map((x,i)=>x-eye[i]);
  const boxes=[[-3.5,3.5,0,p.lower-1.1,-3.5,3.5],...p.heads.map(h=>[h.x-2.8,h.x+2.8,h.y-2.4,h.y+4.0,-4.5,1.5])];
  return boxes.some(box=>{
    const t=[0,1];
    for(let i=0;i<3;i++){
      const margin=i===1?0:r;
      if(!clip(t,eye[i]-box[2*i]+margin,d[i])||!clip(t,box[2*i+1]-eye[i]+margin,-d[i]))return false;
    }
    return true;
  });
}
export function addProjector(m,s,detailed=true){
  const p=projector(s),world=([x,y,z])=>[p.x+x,p.y+y,p.z+z];
  const face=(a,b,c,d,color)=>m.quad(world(a),world(b),world(c),world(d),color);
  const box=(x,y,z,hx,hy,hz,c)=>m.box(p.x+x-hx,p.x+x+hx,p.y+y-hy,p.y+y+hy,p.z+z-hz,p.z+z+hz,c);
  function cylinder(a,b,r,col,sides=8,rEnd=r){
    const axis=unit(b.map((v,i)=>v-a[i])),u=unit(cross(axis,Math.abs(axis[1])>.9?[1,0,0]:[0,1,0])),v=cross(axis,u);
    const ring=(o,t,rad)=>o.map((x,k)=>x+rad*(u[k]*Math.cos(t)+v[k]*Math.sin(t)));
    for(let k=0;k<sides;k++){
      const t=k*2*Math.PI/sides,n=(k+1)*2*Math.PI/sides;
      face(ring(a,t,r),ring(b,t,rEnd),ring(b,n,rEnd),ring(a,n,r),col);
    }
  }
  function rail(a,b){
    cylinder(a.map((v,i)=>v+(i===1?1.05:0)),b.map((v,i)=>v+(i===1?1.05:0)),.059,amber,6);
    cylinder(a.map((v,i)=>v+(i===1?.49:0)),b.map((v,i)=>v+(i===1?.49:0)),.035,nickel,5);
    const n=Math.ceil(Math.hypot(...b.map((v,i)=>v-a[i]))/2.4);
    for(let j=0;j<=n;j++){const q=coordinates(a,b,j/n);box(q[0],q[1]+.52,q[2],.048,.52,.048,steel);}
  }
  const h=p.heads[0].y;
  // Four tapered legs land in bolted bearing shoes. Braces connect matching panel nodes.
  for(const x of [-1,1])for(const z of [-1,1]){
    box(4.8*x,.43,4.8*z,1.45,.43,1.45,nickel);
    cylinder([4.8*x,.8,4.8*z],[1.9*x,p.lower-1,1.9*z],.56,steel,8,.39);
    for(let i=0;i<5;i++){
      const y0=1+i*(p.lower-2)/5,y1=y0+(p.lower-2)/5;
      const a=4.8-2.9*i/5,b=4.8-2.9*(i+1)/5;
      cylinder([a*x,y0,a*z],[-b*x,y1,b*z],.14,nickel,5);
    }
    if(detailed)for(const dx of [-.98,.98])for(const dz of [-.98,.98])cylinder([4.8*x+dx,.83,4.8*z+dz],[4.8*x+dx,1.04,4.8*z+dz],.14,black,6);
  }
  for(const head of p.heads){
    const x=head.x,hand=head.hand;
    for(const z of [-1.15,1.15]){
      cylinder([0,p.lower-4,z],[x,h-.6,z],.35,steel,8);
      cylinder([0,p.lower,z],[x,h-.6,z],.25,nickel,8);
      for(let i=0;i<6;i++){
        const t=i/6,u=(i+1)/6;
        cylinder([x*t,p.lower-4+(h-.6-p.lower+4)*t,z],[x*u,p.lower+(h-.6-p.lower)*u,z],.105,steel,5);
      }
    }
    box(x,h-1.2,-1,3,1.3,2.2,black);
    cylinder([x-3.7,h,-1],[x+3.7,h,-1],1.07,nickel,12);
    cylinder([x,h-.2,0],[x+hand*2.7,h+7,-1.9],1.12,steel,10,.65);
    const bands=detailed?12:6,edges=8,rad=4.9+p.span*.045;
    const vane=(t,y,back=0)=>[x+rad*Math.cos(t),h+7+y*Math.sin(t),-2.2-.42*y*Math.sin(t)+back-.10*(y*y/rad)];
    for(let k=0;k<bands;k++){
      const t=(k+.025)*2*Math.PI/bands,u=(k+.975)*2*Math.PI/bands;
      const panel=(angle,radius,back=0)=>{const pt=vane(angle,radius,back);pt[0]=x+radius*Math.cos(angle);return pt;};
      for(let j=0;j<(detailed?3:1);j++){
        const lo=rad*(.22+.78*j/(detailed?3:1)),hi=rad*(.22+.78*(j+1)/(detailed?3:1));
        face(panel(t,lo),panel(t,hi),panel(u,hi),panel(u,lo),k%3===0?[.21,.36,.37]:[.13,.26,.29]);
        face(panel(u,lo,.24),panel(u,hi,.24),panel(t,hi,.24),panel(t,lo,.24),steel);
      }
      cylinder(panel(t,rad*.22,.36),panel(t,rad,.36),.105,nickel,5);
      cylinder(panel(t,rad),panel(u,rad),.1,ceramic,5);
    }
    cylinder([x,h+7,-2.4],[x,h+8,-5.8],.32,ceramic,edges);
    cylinder([x,h+8,-5.8],[x,h+8.15,-6.2],.54,black,edges);
    if(detailed){
      for(const sgn of [-1,1]){
        cylinder([x+sgn*2.85,h-.2,1.2],[x+sgn*3.3,h+5.2,-.8],.26,black,8);
        cylinder([x+sgn*3.3,h+5.2,-.8],[x+sgn*4.1,h+6.25,-2],.13,nickel,8);
      }
      for(const [j,c] of [[0,bus],[1,coolant],[2,coolant]]){
        const z=3.4+j*.36;
        cylinder([0,p.lower-1.1,z],[x,p.lower-1.1,z],.13,c,8);
        cylinder([x,p.lower-1.1,z],[x,h+1,z],.13,c,8);
        cylinder([x,h+1,z],[x,h+1,.5],.13,c,8);
      }
      box(x,p.lower+1.04,3.85,1.26,.99,.44,black);
      for(let j=-7;j<=7;j++)box(x+j*.155,p.lower+1.11,3.86,.038,.91,.57,nickel);
    }
  }
  for(const [left,right,z0,z1,y,high] of p.decks){
    const ramp=high!==undefined,steps=ramp?Math.ceil((high-y)/.175):1;
    for(let j=0;j<steps;j++){
      const a=z0+(z1-z0)*j/steps,b=z0+(z1-z0)*(j+1)/steps,h0=y+(ramp?(high-y)*(j+1)/steps:0);
      box((left+right)/2,h0-.095,(a+b)/2,(right-left)/2,.095,(b-a)/2,steel);
      if(detailed && ramp)box((left+right)/2,h0+.006,a+.025,(right-left)/2,.006,.025,amber);
    }
    if(detailed){
      for(const x of [left,right])rail([x,y,z0],[x,high??y,z1]);
      if(!ramp){
        for(const z of [z0,z1])for(const [a,b] of [[left,-4.2],[4.2,right]])rail([a,y,z],[b,y,z]);
        for(let x=left+.3;x<right;x+=.45)box(x,y+.012,(z0+z1)/2,.021,.012,(z1-z0)/2,nickel);
      }
    }
  }
  if(detailed){
    // A paired light meter in a hood sights the far head through two steel rings.
    const x=0,y=p.lower,z=4.4;
    box(x,y+.69,z,.15,.69,.13,steel);box(x,y+1.44,z,.7,.20,.29,black);
    for(const [i,c] of [[-1,[-11,.62,.31]],[1,[-12,.65,.88]]])box(x+i*.31,y+1.50,z+.3,.24,.065,.035,c);
    for(const z1 of [z-.4,z-1.4]){box(0,y+1.87,z1,.03,.18,.03,nickel);box(0,y+2.04,z1,.17,.024,.035,amber);}
  }
}
