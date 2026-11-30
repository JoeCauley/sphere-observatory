import {prepareClearFlight,wallDeparture} from './border-crossing/clear-day-flight.mjs';
import {cameraState} from '../packs/kit/native-habitat.mjs';

export async function prepareCanopyWalk(){
  await prepareClearFlight({...wallDeparture(),serviceDoor:true,forestWalk:true});
  const app=window.SphereApp,stage=window.SphereStageFrame,item=SphereBiomeLibrary.entry('super-jungle');
  app.setState({...app.getState(),fov:75,quality:1,time:44101.062,timeRate:1,playing:false});
  app.renderer.spatialUpscaling=new URLSearchParams(location.search).get('display')==='native'?'native-display':'quality';
  document.getElementById('spatialUpscaler').value=app.renderer.spatialUpscaling;
  const base={...item.occurrence.tree.local,altitudeM:2,yaw:0,pitch:0,mode:'walk'};
  const s=cameraState(window,item,base),district=SphereBiomeLibrary.entry('border-transport')?.transport;
  const {surveyForestWalk}=await import('../packs/super-jungle/1.0.0/forest-walk.mjs');
  // The overlay can still be compiling when a fresh browser opens this route.
  // Survey the installed occurrence directly, just as the native habitat does.
  const stand=SphereGround.forestStand(s)??(district&&surveyForestWalk(s,item.occurrence,window,district)),g=stand?.network;
  if(!g)throw Error('The installed forest has no connected canopy near the fallen tree.');
  const groveItem={...item,jungleStand:stand};
  const [x,z]=g.entrance,pose={eastM:x,northM:z,altitudeM:2,
    yaw:Math.atan2(g.bank[0]-x,z-g.bank[1]),pitch:.07,mode:'walk'};
  const view=cameraState(window,groveItem,pose),chart=SphereGround.frame(view),p=chart.local(view.position);
  pose.altitudeM=SphereGround.height(view,chart,p[0],p[2])*1000+1.72;
  app.setState({...cameraState(window,groveItem,pose),walkMode:false,playing:false});
  return ()=>stage.open(item.id,{entry:{geographic:true,pose,horizontalFov:75}});
}
