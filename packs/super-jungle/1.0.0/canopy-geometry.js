/* Walkable fork geometry in metres. The worker and main-thread builds consume identical records. */
(function(root){
'use strict';
const cache=new WeakMap(),tau=Math.PI*2;
function projection(f,s,stand){
  const prior=cache.get(f);if(prior?.stand===stand)return prior;
  const M=root.SphereMath,c=stand.chart,base=f.local(M.mul(c.origin,s.radius));
  const basis=v=>f.basis.map(b=>M.dot(v,b));
  const e=basis(c.east),n=basis(c.north),det=e[0]*n[2]-n[0]*e[2];
  const plane=(x,z)=>[base[0]+.001*(x*e[0]+z*n[0]),base[2]+.001*(x*e[2]+z*n[2])];
  const inverse=(x,z)=>{const dx=(x-base[0])*1000,dz=(z-base[2])*1000;
    return [(n[2]*dx-n[0]*dz)/det,(-e[2]*dx+e[0]*dz)/det];};
  const out={stand,plane,inverse};cache.set(f,out);return out;
}
function emit(mesh,f,s,stand,bounds,walking,height,props){
  const g=stand.network;if(!g)return;
  const M=root.SphereMath,{plane}=projection(f,s,stand),G=(x,z)=>height(...plane(x,z));
  const owner=(x,z)=>{const [a,b]=plane(x,z);return a>=bounds[0]&&b>=bounds[1]&&a<bounds[2]&&b<bounds[3];};
  const mid=g.bank,center=plane(...mid);
  if(center[0]<bounds[0]-.18||center[1]<bounds[1]-.18||center[0]>bounds[2]+.18||center[1]>bounds[3]+.18)return;
  const datum=G(...mid);
  const vertex=(x,y,z)=>{const [a,b]=plane(x,z);return [a,datum+y*.001,b];};
  const soil=(x,z)=>(G(x,z)-datum)*1000;
  const tint=(c,v)=>c.map(k=>k*v);
  const bark=[.265,.153,.084],heart=[.355,.218,.118],moss=[.186,.202,.083];
  const point=(u,h,v)=>[g.origin[0]+g.axis[0]*u+g.perp[0]*v,h,g.origin[1]+g.axis[1]*u+g.perp[1]*v];
  const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
  const grain=(a,b)=>{const d=M.norm(M.sub(vertex(...b),vertex(...a)));
    return Math.round((Math.atan2(d[2],d[0])/tau+.5)*127)+128*Math.round((Math.asin(d[1])/Math.PI+.5)*127);};
  function log(nodes,radii,color=bark,steps=7){
    if(walking&&nodes.length>2&&radii[0]>.25){
      const smooth=[],sizes=[];
      for(let i=0;i<nodes.length-1;i++){
        const a=nodes[Math.max(0,i-1)],b=nodes[i],c=nodes[i+1],d=nodes[Math.min(nodes.length-1,i+2)];
        smooth.push(b,b.map((v,k)=>(-a[k]+9*v+9*c[k]-d[k])/16));sizes.push(radii[i],.5*(radii[i]+radii[i+1]));
      }
      nodes=[...smooth,nodes.at(-1)];radii=[...sizes,radii.at(-1)];
    }
    const rings=nodes.map((p,i)=>{
      const dir=M.norm(M.sub(nodes[Math.min(nodes.length-1,i+1)],nodes[Math.max(0,i-1)]));
      let u=M.cross(dir,[0,1,0]);if(M.length(u)<.01)u=[1,0,0];
      u=M.norm(u);const v=M.norm(M.cross(dir,u));
      return Array.from({length:steps},(_,k)=>{
        const a=tau*k/steps,r=radii[i]*(1+.06*Math.cos(3*a+.3*i));
        return vertex(...M.add(p,M.add(M.mul(u,r*Math.cos(a)),M.mul(v,r*Math.sin(a)))));
      });
    });
    for(let i=1;i<rings.length;i++){
      const p=mix(nodes[i-1],nodes[i],.5);if(!owner(p[0],p[2]))continue;
      for(let k=0;k<steps;k++){const j=(k+1)%steps;
        const A=rings[i-1][k],B=rings[i-1][j],C=rings[i][j],D=rings[i][k],start=mesh.data.length;
        mesh.quad(A,B,C,D,tint(color,.93+.07*(k%3)/2),-20,grain(nodes[i-1],nodes[i]));
        if(steps>=5&&mesh.data.length===start+66){
          const P=vertex(...nodes[i-1]),Q=vertex(...nodes[i]);
          for(const [n,[edge,center]] of [[A,P],[B,P],[C,Q],[A,P],[C,Q],[D,Q]].entries()){
            const normal=M.norm(M.sub(edge,center));for(let axis=0;axis<3;axis++)mesh.data[start+11*n+3+axis]=normal[axis];
          }
        }}
    }
  }
  function tread(route){
    const nodes=route.nodes;
    const rings=nodes.map(([x,h,z],i)=>{
      const prev=nodes[Math.max(0,i-1)],next=nodes[Math.min(nodes.length-1,i+1)];
      const dx=next[0]-prev[0],dz=next[2]-prev[2],l=Math.hypot(dx,dz),nx=-dz/l,nz=dx/l;
      const y=h+(1-Math.min(1,h/3))*soil(x,z)-Math.max(0,1-h/.8)*.075;
      const w=route.halfWidth*(1+.05*Math.sin(i*.57));
      // A worn flat with rounded cambium shoulders, a keel and two longitudinal flutes.
      return [[-1,-.22],[-.73,.01],[0,.07],[.73,.01],[1,-.22],[.87,-.85],[.40,-1.55],[-.2,-1.75],[-.78,-1.16]]
        .map(([t,dy])=>vertex(x+nx*w*t,y+dy,z+nz*w*t));
    });
    for(let i=1;i<rings.length;i++){
      const p=mix(nodes[i-1],nodes[i],.5);if(!owner(p[0],p[2]))continue;
      for(let k=0;k<rings[i].length;k++){
        const j=(k+1)%rings[i].length,c=k===1||k===2?heart:k===0?moss:bark;
        mesh.quad(rings[i-1][k],rings[i][k],rings[i][j],rings[i-1][j],tint(c,.94+.06*Math.sin(i*.41+k)),k===1||k===2?-18:-20,grain(nodes[i-1],nodes[i]));
      }
      if(!props.includes(route.id))props.push(route.id);
    }
  }
  function forkFloor(x,z,h,r,phase,elongation=1){
    if(!owner(x,z))return;
    const top=vertex(x,h+.06,z),bottom=vertex(x,h-r*.65,z),ring=[];
    for(let k=0;k<12;k++){
      const a=phase+k*tau/12,reach=r*(.95+.05*Math.sin(a*3));
      ring.push(vertex(x+Math.cos(a)*reach,h-.025,z+Math.sin(a)*reach*elongation));
    }
    for(let k=0;k<ring.length;k++){const j=(k+1)%ring.length;
      mesh.tri(top,ring[k],ring[j],heart,-18);mesh.tri(bottom,ring[j],ring[k],tint(bark,.88+.12*(k%3)/2),-16);}
  }
  for(const route of g.paths)tread(route);
  for(const [i,host] of g.hosts.entries()){
    const u=i?g.span:0,sign=i?1:-1,base=point(u,0,0);base[1]=soil(base[0],base[2])-.12;
    const trunk=[base,point(u+sign*.7,4.2,-.4),point(u+sign*.6,g.forkH-2,-.6),
      point(u-sign*1.15,g.crownH-4,-1.6),point(u-sign*1.55,host.height*.83,-1.9),point(u-sign*2.1,host.height,0)];
    log(trunk,[2.2,1.65,1.35,1.16,.82,.38],bark,walking?11:6);
    const lower=[host.lower[0],g.forkH-.7,host.lower[1]];
    log([trunk[1],mix(trunk[2],lower,.52),lower],[1.52,1.25,1.35],bark,8);
    forkFloor(lower[0],lower[2],g.forkH,2.04,host.phase);
    if(i){
      const crown=point(u+3,g.crownH,2);
      log([trunk[2],point(u+2,g.crownH-4,2),[crown[0],crown[1]-1.2,crown[2]]],[1.38,1.63,2.1],bark,9);
      forkFloor(crown[0],crown[2],g.crownH,3.58,host.phase,.91);
      for(const side of [-1,1]){
        log([trunk[3],point(u+1,g.crownH+1.2,2+side*3.6),point(u+.2,g.crownH+4.3,2+side*4.2),point(u-2,g.crownH+6,2+side*3.8)],[1.14,.72,.46,.23],bark,7);
      }
    }
    // The prop roots join the bole above its flare and splay to either side of the two exits.
    for(const side of [-1,1]){
      const spread=3+(i?.8:0),toe=point(u+sign*spread,0,side*9);
      toe[1]=soil(toe[0],toe[2])-.45;
      log([trunk[1],point(u+sign*1.7,2.9,side*3.5),point(u+sign*3.1,1.1,side*5.8),toe],[1.55,1.25,.89,.26],bark,7);
    }
  }
  // Interlocked prop-root vaults. The passage runs under the bridge along the perpendicular.
  let dripRoot;
  for(const [i,v] of g.vaults.entries()){
    const d=g.span,bend=.9*Math.sin(i*2+.6),h=4.5+.64*Math.cos(i*2);
    const centers=[[0,4.8,-.3],[d*.19,1.4,v+.8],[d*.30,2.15,v-.65],[d*.40,h,v],[d*.56,h+.42,v+bend],[d*.69,3.1,v-.3],[d*.77,1.25,v+.8],[d,6,0]]
      .map(([u,y,z])=>point(u,y,z));
    if(i===g.vaults.length-1)dripRoot=centers[4];
    log(centers,[1.06,1.18,.95,.85,.76,1.05,1.37,1.26],bark,walking?9:5);
    for(const k of [1,6]){
      const p=centers[k],toe=[p[0]+g.axis[0]*.65,0,p[2]+g.axis[1]*.65];toe[1]=soil(toe[0],toe[2])-.5;
      log([p,toe],[1.15,1.58],bark,7);
    }
  }
  // Lateral knees carry the long sweep of the returning bough and ground its mass.
  const descent=g.paths[3].nodes;
  for(const fraction of [.33,.67]){
    const i=Math.round((descent.length-1)*fraction),joint=descent[i],next=descent[i+1];
    const dx=next[0]-joint[0],dz=next[2]-joint[2],l=Math.hypot(dx,dz),nx=-dz/l,nz=dx/l;
    const base=[joint[0]+nx*3.1,0,joint[2]+nz*3.1];base[1]=soil(base[0],base[2])-.35;
    log([base,[base[0]+nx*.8,base[1]+2.7,base[2]+nz*.8],
      [joint[0]+nx*2,joint[1]-2.2,joint[2]+nz*2],[joint[0],joint[1]-1.05,joint[2]]],[1.19,.85,.61,.44],bark,6);
  }
  if(owner(...mid))props.push(g.id);
  root.SphereCanopyDress.emit({mesh,stand,walking,g,owner,soil,point,vertex,log,dripRoot});
}
root.SphereCanopyGeometry={projection,emit};
})(typeof window==='undefined'?globalThis:window);