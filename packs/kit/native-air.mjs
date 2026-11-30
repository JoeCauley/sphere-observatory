import {airField,sampleAir,airResponse} from './local-air.mjs';

const kinds=['dark-age-forest','super-jungle','ultra-desert','winter-hell','ruined-shell','machine-expanse','rustwater-marsh','chalk-archipelago','mycelium-sea','violet-labyrinth'];
const memories=new Map();

export function nativeAir(s,time,weather,host=window){
  const id=/^biome-([0-9])$/.exec(s.siteId??'');
  if(!id || !s.siteAnchor || s.localAir)return null;
  const M=host.SphereMath,eyeHeight=(s.radius-M.length(s.position))*1000;
  if(eyeHeight>30000)return null;
  const stationAir=host.SphereStageFrame?.surveyAir?.(s);
  const kind=['station','vacuum'].includes(stationAir)?stationAir:kinds[Number(id[1])],axes=host.SphereSites.shellFrame(s.siteAnchor),anchor=M.mul(s.siteAnchor,s.radius);
  const metric=v=>axes.map(a=>M.dot(a,v)),eye=metric(M.sub(s.position,anchor)).map(v=>v*1000);
  const pose={eastM:eye[0],altitudeM:eyeHeight,northM:eye[2]},direct=host.SphereStageFrame?.current?1:host.SphereCollection.visibility(s.position,s,8);
  const field=airField(kind,pose,time,{weather:false,direct}),step=180;
  // Record each hollow in the stable chart of the site. Adjacent chart cells
  // contribute simultaneously, including on the two sides of a cell edge.
  if(weather && eyeHeight<150 && ['rustwater-marsh','super-jungle','violet-labyrinth'].includes(kind)){
    const tx=Math.floor(eye[0]/step),tz=Math.floor(eye[2]/step);
    for(let i=tx-1;i<=tx+1;i++)for(let j=tz-1;j<=tz+1;j++){
      const x=(i+.5+.16*Math.sin(j*1.7+i))*step,z=(j+.5+.18*Math.cos(i*.9-j))*step;
      if(Math.hypot(eye[0]-x,eye[2]-z)>step*1.55)continue;
      const height=host.SphereGround.geographic(M.norm(M.add(anchor,M.mul(M.add(M.mul(axes[0],x),M.mul(axes[2],z)),.001))),s)*1000;
      field.blobs.push(...airField(kind,pose,time,{source:[x,height,z],direct}).blobs);
    }
  }
  const reading=sampleAir(field,eye),key=[s.seed,s.siteId,...s.siteAnchor].join('/');
  if(!memories.has(key)){if(memories.size>=4)memories.delete(memories.keys().next().value);memories.set(key,{});}
  const memory=memories.get(key),now=performance.now(),dt=(now-(memory.last??now))/1000;
  const velocity=memory.eye && dt>.0001?eye.map((x,i)=>(x-memory.eye[i])/dt):[0,0,0];
  const [yaw,pitch]=airResponse(memory,reading,velocity,dt,s.walkMode);
  memory.eye=eye;memory.last=now;
  const right=M.norm(M.cross(s.forward,s.up)),forward=M.norm(M.add(s.forward,M.add(M.mul(right,yaw),M.mul(s.up,pitch))));
  const up=M.norm(M.cross(right,forward));
  return {view:{forward,up},field,reading,eye,right:metric(right),up:metric(up),forward:metric(forward)};
}
