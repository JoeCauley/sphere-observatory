// Tangent-chart metres and simulation seconds. Each bounded parcel has density
// k (1-r²)² inside its ellipsoid. Its line integral has a closed antiderivative.
const habitat={
 'dark-age-forest':[1.20,.55,.20],'ultra-desert':[.84,2.9,1.2],'winter-hell':[1.34,2.4,-.60],
 'ruined-shell':[.95,.83,.15],'machine-expanse':[1.09,1.7,.31],'chalk-archipelago':[1.15,2.4,-1.1],'mycelium-sea':[1.18,.43,.31],
 'infinite-industry':[1.12,3.3,-1.1], 'infinite-meadow':[1.18,2.1,.65],
 'super-jungle':[1.20,.68,.32], 'rustwater-marsh':[1.21,.9,-.4],
 'sideways-city':[1.16,1.4,.55], 'infinite-new-york':[1.17,1.1,.45],
 'violet-labyrinth':[.38,1.6,-.22], station:[1.18,.16,0],vacuum:[0,0,0]
};
export const zero={density:0,extinction:0,wind:[0,0,0]};
const frac=x=>x-Math.floor(x);
export function airField(kind,pose,time,options={}){
  const config=habitat[kind]??habitat[options.native]??habitat['infinite-meadow'];
  const base=config[0]*Math.exp(-Math.max(0,pose.altitudeM)/7800);
  if(!base)return {kind:'vacuum',density:0,wind:[0,0,0],blobs:[],tint:[0,0,0]};
  const wind=[config[1],0,config[2]],blobs=[];
  const patch=(x,y,z,rx,ry,rz,k)=>blobs.push({center:[x,y,z],radius:[rx,ry,rz],k});
  const [x,y,z]=options.source??[0,0,0];
  const lit=options.direct??1;
  const tint=kind==='infinite-industry'?[.62,.66,.61]:kind==='violet-labyrinth'?[.47,.42,.49]:[.72,.82,.78];
  if(options.weather!==false){
    if(kind==='infinite-industry' && options.power!==false){
      // A continuous train leaves the extraction mouth in the prevailing wind.
      const output=options.rolling?1.45:.68;
      for(let j=0;j<6;j++){
        const age=frac(time/21+j/6)*21,u=age/21,breath=Math.sin((time-age)*.82);
        const spread=1.65+.37*age;
        patch(x+wind[0]*age+.52*u*breath,y+age*1.65,z+wind[2]*age+1.2*u*Math.sin(age*.7+breath),
          spread*1.45,spread*.88,spread,output*.16*(1-u)**1.3*Math.min(1,age/.8));
      }
    }else if(['super-jungle','infinite-meadow','rustwater-marsh','sideways-city','infinite-new-york','violet-labyrinth'].includes(kind)){
      const jungle=kind==='super-jungle',marsh=kind==='rustwater-marsh',mineral=kind==='violet-labyrinth';
      const distance=Math.hypot(pose.eastM-x,pose.northM-z);
      const width=jungle?16:marsh?45:mineral?9:32;
      if(distance<540){
        for(let j=0;j<3;j++){
          const phase=time/(jungle?115:220)+j*2.0944,offset=(j-1)*(jungle?17:69);
          const strength=jungle?.012:marsh?.026:mineral?.005:.005*(1-.9*lit);
          patch(x+offset+width*.62*Math.sin(phase),y+(jungle?5:2.5)+1.1*Math.sin(phase*.7),
                z+width*.5*Math.sin(phase+.8),width*(1+.22*j),jungle?4.5:3.1,width*.62,strength);
        }
      }
    }
  }
  return {kind,density:base,wind,blobs,tint:tint.map(c=>c*(.18+.82*lit))};
}
export function sampleAir(field,at){
  let extinction=0,rise=0;
  for(const b of field.blobs){
    let q=0;for(let i=0;i<3;i++)q+=((at[i]-b.center[i])/b.radius[i])**2;
    if(q<1){const amount=b.k*(1-q)**2;extinction+=amount;rise+=amount*30;}
  }
  return {density:field.density,extinction,wind:[field.wind[0]+rise*.23,rise,field.wind[2]-rise*.10]};
}
// First entry into an optically dense parcel, measured along the flight course.
export function denseAirAhead(field,eye,ray,threshold=.012){
  let nearest=Infinity;
  for(const blob of field?.blobs??[]){
    if(blob.k<=threshold)continue;
    let a=0,b=0,c=-(1-Math.sqrt(threshold/blob.k));
    for(let i=0;i<3;i++){
      const o=(eye[i]-blob.center[i])/blob.radius[i],v=ray[i]/blob.radius[i];
      a+=v*v;b+=o*v;c+=o*o;
    }
    if(c<=0)return 0;
    const disc=b*b-a*c;if(!(a>0 && disc>=0))continue;
    const along=(-b-Math.sqrt(disc))/a;if(along>=0)nearest=Math.min(nearest,along);
  }
  return nearest;
}
export function opticalDepth(field,eye,ray,nearestSolid=Infinity){
  let total=0;
  for(const b of field.blobs){
    const o=eye.map((x,i)=>(x-b.center[i])/b.radius[i]),d=ray.map((x,i)=>x/b.radius[i]);
    const a=d.reduce((q,x)=>q+x*x,0),v=o.reduce((q,x,i)=>q+x*d[i],0)/a;
    const h=1-o.reduce((q,x,i)=>q+(x-v*d[i])**2,0);if(h<=0)continue;
    const span=Math.sqrt(h/a),lo=Math.max(v,-span),hi=Math.min(v+nearestSolid,span);
    if(hi<=lo)continue;
    const F=t=>t*(h*h-2*h*a*t*t/3+a*a*t**4/5);
    total+=b.k*(F(hi)-F(lo));
  }
  return total;
}
export function airResponse(memory,reading,velocity,dt,walking=false){
  if(walking || !reading.density || !(dt>0 && dt<.3)){memory.wind=[...reading.wind];memory.yaw=memory.pitch=0;return [0,0];}
  const previous=memory.wind??reading.wind,drag=Math.exp(-dt*4),blend=1-Math.exp(-dt*8);
  const rel=Math.hypot(...velocity.map((x,i)=>x-reading.wind[i]));
  const force=Math.min(1,reading.density*rel*rel/6000);
  const kick=i=>Math.max(-.0025,Math.min(.0025,(reading.wind[i]-previous[i])*.0008*force));
  memory.yaw=(memory.yaw??0)*drag+kick(0);memory.pitch=(memory.pitch??0)*drag+kick(1);
  memory.wind=previous.map((v,i)=>v+(reading.wind[i]-v)*blend);
  return [memory.yaw,memory.pitch];
}
