/* Attached botanical detail. All spatial inputs are metres in the native occurrence chart. */
(function(root){
'use strict';
const tau=2*Math.PI,material={leaf:-21,pool:-22,stone:-23,drop:-24};
function emit(ctx){
  const {mesh,stand,walking,g,owner,soil,point,vertex,log,dripRoot}=ctx;
  const soft=mesh.triangles.length;
  let seed=g.seed>>>0;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const along=(p,a,r,h=0,w=0)=>[p[0]+Math.cos(a)*r-Math.sin(a)*w,p[1]+h,p[2]+Math.sin(a)*r+Math.cos(a)*w];
  const mix=(a,b,t)=>a.map((n,i)=>n+(b[i]-n)*t);
  function face(a,b,c,uv,shade,phase){
    const start=mesh.data.length;mesh.tri(vertex(...a),vertex(...b),vertex(...c),[0,0,shade],material.leaf,phase);
    if(mesh.data.length!==start+33)return;
    for(let i=0;i<3;i++){mesh.data[start+11*i+6]=uv[i][0];mesh.data[start+11*i+7]=uv[i][1];}
  }
  // Each half of a banana-like lamina folds away from a raised midrib.
  // Notches remove individual edge panels, leaving the opaque blade open to daylight.
  function leaf(base,a,L,w,rise,droop,age,phase,tipTarget=null){
    const sections=walking?7:3,curl=Math.sin(phase*11)*.15;
    function sample(t,v){
      const rib=tipTarget?mix(base,tipTarget,t):along(base,a,L*t,rise*t-droop*t*t+Math.sin(Math.PI*t)*L*.16,curl*L*t*t);
      const half=w*(.018+.982*Math.pow(Math.max(0,Math.sin(Math.PI*t**.85)),.72))*(1-.23*t);
      const fray=age>.67&&v!==0&&Math.sin((t*sections+1)*4.7+phase*9+v*3)>.56?.56:1;
      return along(rib,a,0,-half*(.18+.17*t)*Math.abs(v)+.06*w*v*Math.sin(phase+t*5),half*v*fray);
    }
    for(let j=0;j<sections;j++)for(const side of [-1,1]){
      const t=j/sections,u=(j+1)/sections,A=sample(t,0),B=sample(t,side),C=sample(u,side),D=sample(u,0);
      const uv=[[t,.5],[t,.5+.5*side],[u,.5+.5*side],[u,.5]];
      face(A,B,C,uv.slice(0,3),age,phase);face(A,C,D,[uv[0],uv[2],uv[3]],age,phase);
    }
  }
  function spray(u,v,h,size,count,seedPhase){
    const base=point(u,h,v),localH=h<.05?soil(base[0],base[2]):h;base[1]=localH;
    const draws=Array.from({length:count},()=>[random(),random(),random(),random()]);
    if(!owner(base[0],base[2]))return;
    for(const [k,vars] of draws.entries()){
      const [r,l,age,ph]=vars,a=seedPhase+k*2.39996+.35*r;
      const shoulder=along(base,a,size*(.3+.25*r),size*(.57+.5*l));
      const bud=along(base,a,size*.13,size*.50);
      log([base,bud,shoulder],[.04*size,.034*size,.022*size],[.182,.257,.098],4);
      leaf(shoulder,a,size*(.84+.40*l),size*(.21+.14*r),size*(.65+.24*l),size*(.88+.44*r),age,ph);
    }
  }
  // Pockets leave the through-passage, the walking tread and the crown sightline clear.
  for(const [u,v,h,size,count] of [
    [g.span*.20,10,0,2.1,5],[g.span*.78,12,0,2.35,6],[g.span*.21,-10,0,1.7,5],[g.span*.82,-8,0,2.2,5],
    [g.span*.38,7.7,0,2.45,5],[g.span*.76,3,0,1.85,5],[-5,2,0,2.15,6],[g.span+5,-3,0,2.54,6],
    [0,-2,g.forkH+1.7,1.6,5],[g.span,-2,g.crownH+2,1.85,6],[g.span+3,-3,g.crownH+.4,1.48,4],
    [g.span+1,5.60,g.crownH+1.2,2.0,5]]){
    spray(u,v,h,size,count,random()*tau);
  }
  for(const [route,t] of [[g.paths[0],.32],[g.paths[2],.59],[g.paths[3],.48]]){
    const k=Math.round(t*(route.nodes.length-1)),node=route.nodes[k],next=route.nodes[k+1];
    const dx=next[0]-node[0],dz=next[2]-node[2],length=Math.hypot(dx,dz);
    const x=node[0]-dz/length*(route.halfWidth-.24)-g.origin[0],z=node[2]+dx/length*(route.halfWidth-.24)-g.origin[1];
    spray(x*g.axis[0]+z*g.axis[1],x*g.perp[0]+z*g.perp[1],node[1]-.24,1.58,4,random()*tau);
  }
  for(let i=0;i<(walking?46:20);i++){
    const u=-38+random()*(g.span+96),v=-40+random()*90,size=1.05+random()*1.8,ph=random()*tau;
    if(Math.abs(u-g.span*.5)<5&&Math.abs(v)<18)continue;
    spray(u,v,0,size,walking?5:3,ph);
  }
  // Leaf rosettes hang from actual fork arms, each with its own crown outline.
  for(let i=0;i<2;i++){
    const host=g.hosts[i],u=i*g.span;
    for(let j=0;j<7;j++){
      const a=host.phase+j*2.40,spread=host.radius*(.52+.21*random()),tip=point(u+Math.cos(a)*spread,host.height*(.69+.032*j),Math.sin(a)*spread);
      const knee=point(u+Math.cos(a)*spread*.42,tip[1]-1.25,Math.sin(a)*spread*.40);
      log([point(u,tip[1]-4,0),knee,tip],[.61,.38,.13],[.229,.153,.080],6);
      spray(u+Math.cos(a)*spread,Math.sin(a)*spread,tip[1]-.1,2.5+random(),walking?7:4,a);
    }
  }
  if(walking){
    // A woody liana hangs in a catenary-like sag between two stem attachments.
    for(const [level,side] of [[g.forkH+3,-1],[g.crownH-2,1]]){
      const A=point(-.5,level,side*1.4),B=point(g.span+.2,level+2,side*1.3),path=[];
      for(let k=0;k<=12;k++){const t=k/12,m=mix(A,B,t);m[1]-=3.5*Math.sin(Math.PI*t);path.push(m);}
      log(path,path.map(()=>.105),[.199,.164,.070],5);
      for(let j=1;j<12;j++){
        const anchor=path[j],len=.7+random()*2.5,phase=random()*tau;
        const end=along(anchor,phase,.2,-len);
        log([anchor,mix(anchor,end,.57),end],[.064,.041,.012],[.139,.166,.072],4);
        if(!owner(end[0],end[2]))continue;
        for(let k=0;k<6;k++){const t=k/6,p=mix(anchor,end,t+.08);leaf(p,phase+k*2.4,.28+.18*(1-t),.085,.03,.21,k*.13,k*.12);}
      }
    }
    // A continuous runner creeps along the root, climbs the trunk and spirals around bark.
    for(const [i,h] of g.hosts.entries()){
      const u=i*g.span,stem=[],sgn=i?1:-1;
      for(let k=0;k<=9;k++){const t=k/9;stem.push(point(u+sgn*(3-2.1*t),.12+3.95*t,9*(1-t)));}
      for(let k=1;k<=35;k++){const t=k/35,a=t*6.4+1.1;stem.push(point(u+sgn*.55+1.52*Math.cos(a),4+12*t,1.42*Math.sin(a)-.35));}
      log(stem,stem.map((_,k)=>.061-.035*k/stem.length),[.135,.147,.066],4);
      for(let k=1;k<stem.length;k++){const p=stem[k],a=k*2.40;if(owner(p[0],p[2]))leaf(p,a,.31+.12*Math.sin(k)**2,.16,.07,.09,.40+.12*Math.sin(k),k*.07);}
    }
  }
  const [px,pz]=g.pool;
  if(owner(px,pz)){
    const water=soil(px,pz)+.84,depth=2.83;
    const xz=(u,v)=>[px+g.axis[0]*u+g.perp[0]*v,pz+g.axis[1]*u+g.perp[1]*v];
    const waterPoint=(u,v)=>{const p=xz(u,v);return vertex(p[0],water,p[1]);};
    const count=30;
    for(let k=0;k<count;k++){
      const a=tau*k/count,b=tau*(k+1)/count,uv=[[0,0],[4.45*Math.cos(a),3.65*Math.sin(a)],[4.45*Math.cos(b),3.65*Math.sin(b)]],start=mesh.data.length;
      mesh.tri(...uv.map(p=>waterPoint(...p)),[0,0,0],material.pool,depth);
      for(let j=0;j<3;j++){mesh.data[start+11*j+6]=uv[j][0];mesh.data[start+11*j+7]=uv[j][1];}
    }
    // One tip, one ballistic drop and one analytic impact share the exact same horizontal point.
    const tip=[px,water+depth,pz],base=along(tip,.25,-1.95,.52),elbow=along(base,.25,-.45,.26);
    log([dripRoot,elbow,base],[.14,.085,.048],[.22,.27,.11],5);leaf(base,.25,2,.54,0,0,.24,-.4,tip);
    const pole=(h)=>vertex(px,tip[1]+h,pz),ring=[];
    for(let j=0;j<8;j++)ring.push(vertex(px+.035*Math.cos(tau*j/8),tip[1]-.037,pz+.035*Math.sin(tau*j/8)));
    for(let j=0;j<8;j++){const k=(j+1)%8;mesh.tri(pole(.045),ring[j],ring[k],[.31,.57,.67],material.drop,depth);mesh.tri(pole(-.090),ring[k],ring[j],[.53,.79,.78],material.drop,depth);}
    for(let j=0;j<32;j++){
      const a=j*2.39996,r=.70+.42*random(),[x,z]=xz(3.65*Math.cos(a)*r,3*Math.sin(a)*r),y=soil(x,z),size=.095+.29*random();
      const ring=[];for(let k=0;k<6;k++)ring.push(vertex(x+size*Math.cos(tau*k/6),y+.06,z+.72*size*Math.sin(tau*k/6)));
      for(let k=0;k<6;k++)mesh.tri(vertex(x+.11*size,y+.62*size,z),ring[k],ring[(k+1)%6],[.132+.03*(j%2),.145,.113],material.stone);
    }
  }
  mesh.triangles.length=soft;
}
root.SphereCanopyDress={emit};
})(typeof window==='undefined'?globalThis:window);