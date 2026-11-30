import {denseAirAhead} from './local-air.mjs';
// Distances and speeds are metres and seconds in the pack's local tangent chart.
export function closingSpeed(distance, requested, acceleration=34, riseTime=.65) {
  if(!Number.isFinite(distance))return requested;
  const d=Math.max(0,distance),r=acceleration*riseTime;
  // Reserve v*riseTime of travel while the braking force builds, then v²/(2a).
  return Math.min(requested,Math.max(1.8,Math.sqrt(r*r+2*acceleration*d)-r));
}
export function firstSurface(p,dir,range,support,blocked){
  const gap=t=>{
    const x=p.eastM+dir[0]*t,z=p.northM+dir[2]*t,y=p.altitudeM+dir[1]*t;
    return y-1.7-support(x,z,y-1.7)<=-.0001 || Boolean(blocked?.(x,z,y,false));
  };
  const current=p.altitudeM-1.7-support(p.eastM,p.northM,p.altitudeM-1.7);
  const ground=dir[1]<-.0001?Math.max(0,current/-dir[1]):Infinity;
  let previous=0;
  for(let t=1;t<range;t+=Math.max(.85,Math.min(18,t*.18))){
    if(gap(t)){
      let a=previous,b=t;
      for(let i=0;i<7;i++){const mid=(a+b)/2;if(gap(mid))b=mid;else a=mid;}
      return Math.min(ground,b);
    }
    previous=t;
  }
  return ground;
}
function airBound(p,direction,wanted,field){
  if(!field?.density)return wanted;
  const distance=denseAirAhead(field,[p.eastM,p.altitudeM,p.northM],direction);
  // A plume permits slow transit. A solid requires a full stop.
  const penetration=22/Math.sqrt(Math.max(.08,field.density));
  return Math.min(wanted,penetration+closingSpeed(distance,wanted));
}
export function limitApproach(p,direction,wanted,dt,motion,support,blocked,field) {
  if(!(dt>0 && wanted>0))return 0;
  // The flat shell bound covers the long, fast part. Near relief, include solids
  // that the course can actually hit, including a low overhang or a gantry.
  const clearance=p.altitudeM-1.7-support(p.eastM,p.northM,p.altitudeM-1.7);
  const range=Math.min(650,Math.max(16,wanted*.8+wanted*wanted/68));
  const hit=clearance<210?firstSurface(p,direction,range,support,blocked):
      direction[1]<-.0001?Math.max(0,clearance/-direction[1]):Infinity;
  const a=34+Math.max(0,clearance-1800)*.13;
  const bound=airBound(p,direction,closingSpeed(hit,wanted,a),field);
  const last=motion.commandMps??Math.min(2,bound);
  motion.commandMps=Math.min(bound,last+(a+last*.8)*dt);
  motion.closingDistance=hit;
  return motion.commandMps;
}
// A monotone distance clock. At astronomical ranges it traverses fixed ratios
// per second. Near the endpoint its stopping distance sets the closing speed.
export function advanceApproach(script,dt,p,field){
  const dy=script.to.altitudeM-script.from.altitudeM;
  const length=script.lengthM??=Math.hypot(script.to.eastM-script.from.eastM,script.to.northM-script.from.northM,dy);
  const left=Math.max(0,length-(script.travelledM??0));
  if(left<.035 || length===0)return {pos:1,alt:1,done:true};
  const target=closingSpeed(left,150+Math.max(0,left-1600)*.55,34+Math.max(0,left-1800)*.5);
  const dir=[(script.to.eastM-script.from.eastM)/length,dy/length,(script.to.northM-script.from.northM)/length];
  const speed=p?airBound(p,dir,target,field):target;
  const v=script.speedMps??Math.min(speed,Math.max(2,length*.04));
  script.speedMps=Math.min(speed,v+(32+left*.32)*dt);
  script.travelledM=Math.min(length,(script.travelledM??0)+script.speedMps*dt);
  const fraction=script.travelledM/length;
  return {pos:fraction,alt:fraction,done:fraction>=1};
}
