import {airField,sampleAir,airResponse} from './local-air.mjs';
import {drawAir,retireAir} from './air-volume.mjs';
export {airField,sampleAir,drawAir,retireAir};
export function airCamera(memory,kind,p,time,options={}){
  const eye=[p.eastM,p.altitudeM,p.northM],field=airField(kind,p,time,options),point=sampleAir(field,eye);
  const wall=performance.now(),dt=(wall-(memory.last??wall))/1000;
  const velocity=memory.eye && dt>0?eye.map((v,i)=>(v-memory.eye[i])/dt):[0,0,0];
  const shift=airResponse(memory,point,velocity,dt,p.mode==='walk');
  memory.field=field;memory.last=wall;memory.eye=eye;memory.reading={kind:field.kind,weather:options.weather!==false,...point,shift,source:options.source??null};
  return {field,pose:{...p,yaw:p.yaw+shift[0],pitch:p.pitch+shift[1]},eye};
}
