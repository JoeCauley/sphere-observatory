/* Elevation and tessellation for the planted corridor. Units are metres in the occurrence chart. */
(function(root){
'use strict';
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const gauss=(x,z,a,b)=>Math.exp(-(x*x/(a*a)+z*z/(b*b)));
function corridor(stand,x,z){
  const t=stand.buttress.local,f=stand.fallen.local,dx=f.eastM-t.eastM,dz=f.northM-t.northM;
  const t0=Math.max(0,Math.min(1,((x-t.eastM)*dx+(z-t.northM)*dz)/(dx*dx+dz*dz)));
  return Math.hypot(x-(t.eastM+t0*dx),z-(t.northM+t0*dz));
}
function poolCoordinates(g,x,z){
  const dx=x-g.pool[0],dz=z-g.pool[1];return [dx*g.axis[0]+dz*g.axis[1],dx*g.perp[0]+dz*g.perp[1]];
}
function relief(stand,x,z){
  const g=stand.network,f=stand.fallen,dist=corridor(stand,x,z);
  if(dist>=178)return 0;
  const strength=1-smooth(112,178,dist),seed=(g.seed%317)*.037;
  let h=2.9+1.5*Math.sin(x*.036+z*.021+seed)+.83*Math.cos(z*.063-x*.019)+.46*Math.sin(z*.093+x*.047);
  const fx=x-f.local.eastM,fz=z-f.local.northM,u=fx*Math.cos(f.angle)+fz*Math.sin(f.angle),v=-fx*Math.sin(f.angle)+fz*Math.cos(f.angle);
  h+=3.4*gauss(u-1.5,v,5.1,9)-2.1*gauss(u+7,v,5.5,8);
  // The heave drains downhill to a sheltered depression beside the crossing.
  const a=[f.local.eastM-7*Math.cos(f.angle),f.local.northM-7*Math.sin(f.angle)],dx=g.pool[0]-a[0],dz=g.pool[1]-a[1],len=Math.hypot(dx,dz);
  const t=((x-a[0])*dx+(z-a[1])*dz)/(len*len);
  if(t>=0&&t<=1){const lateral=(-(x-a[0])*dz+(z-a[1])*dx)/len-1.4*Math.sin(t*Math.PI*2);
    h-=1.05*Math.exp(-lateral*lateral/6)*smooth(0,.12,t)*(1-smooth(.9,1,t));}
  const [px,pz]=poolCoordinates(g,x,z),rho=Math.hypot(px/3.75,pz/3.05);
  const bowl=.72+2.05*smooth(.35,1.20,rho),blend=1-smooth(1.2,3.8,rho);
  return strength*Math.max(.16,h+(bowl-h)*blend);
}
function resolution(stand,x,z){
  const [u,v]=poolCoordinates(stand.network,x,z),pool=Math.hypot(u,v);
  const f=stand.fallen.local,rootDistance=Math.hypot(x-f.eastM,z-f.northM);
  return pool<18?16:Math.min(rootDistance,pool)<34?8:Math.min(rootDistance,pool)<60?4:1;
}
function refine(x,z,step,sub,edges,sample,triangle){
  const stride=step/sub;
  for(let j=0;j<sub;j++)for(let i=0;i<sub;i++){
    const a=x+i*stride,b=z+j*stride,ring=[];
    const edge=(n,x0,z0,dx,dz)=>{for(let k=0;k<n;k++)ring.push(sample(x0+dx*k/n,z0+dz*k/n));};
    edge(j===0?edges[0]/sub:1,a,b,stride,0);
    edge(i===sub-1?edges[1]/sub:1,a+stride,b,0,stride);
    edge(j===sub-1?edges[2]/sub:1,a+stride,b+stride,-stride,0);
    edge(i===0?edges[3]/sub:1,a,b+stride,0,-stride);
    if(ring.length===4){triangle(ring[0],ring[2],ring[1]);triangle(ring[0],ring[3],ring[2]);}
    else{const middle=sample(a+stride*.5,b+stride*.5);for(let k=0;k<ring.length;k++)triangle(middle,ring[(k+1)%ring.length],ring[k]);}
  }
}
root.SphereJungleSoil={corridor,poolCoordinates,relief,resolution,refine};
})(typeof window==='undefined'?globalThis:window);