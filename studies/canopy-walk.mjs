import {prepareClearFlight,wallDeparture} from './border-crossing/clear-day-flight.mjs';
import {cameraState} from '../packs/kit/native-habitat.mjs';

export async function prepareCanopyWalk(){
  await prepareClearFlight({...wallDeparture(),serviceDoor:true,forestWalk:true});
  const app=window.SphereApp,stage=window.SphereStageFrame,item=SphereBiomeLibrary.entry('super-jungle');
  app.setState({...app.getState(),fov:75,quality:1,time:44101.062,timeRate:1,playing:false});
  app.renderer.spatialUpscaling=new URLSearchParams(location.search).get('display')==='native'?'native-display':'quality';
  document.getElementById('spatialUpscaler').value=app.renderer.spatialUpscaling;
  const base={...item.occurrence.tree.local,altitudeM:2,yaw:0,pitch:0,mode:'walk'};
  const s=cameraState(window,item,base),stand=SphereGround.forestStand(s),g=stand?.network;
  if(!g)throw Error('This forest has no connected canopy near the fallen tree.');
  const [x,z]=g.entrance,pose={eastM:x,northM:z,altitudeM:2,
    yaw:Math.atan2(g.bank[0]-x,z-g.bank[1]),pitch:.07,mode:'walk'};
  const view=cameraState(window,item,pose),chart=SphereGround.frame(view),p=chart.local(view.position);
  pose.altitudeM=SphereGround.height(view,chart,p[0],p[2])*1000+1.72;
  app.setState({...cameraState(window,item,pose),walkMode:false,playing:false});
  return ()=>stage.open(item.id,{entry:{geographic:true,pose,horizontalFov:75}});
}
