import {prepareClearFlight,wallDeparture} from './border-crossing/clear-day-flight.mjs';
import {prepareMillVisit} from './industry-rolling-mill.mjs';
import {stationRecord} from '../packs/border-transport/0.10.0/atlas.mjs';
import {landing} from '../packs/border-transport/0.10.0/projector.mjs';

// The fresh expedition uses the same Atlas placements and persisted geometry as
// a returning pilot. The visitor can always leave a mark and take over an approach.
export async function prepareProjectorFlight(params){
  const trip=await prepareClearFlight({...wallDeparture(),forestWalk:true});
  const enterMill=await prepareMillVisit();
  const lib=window.SphereBiomeLibrary,app=window.SphereApp,horizontalFov=75;
  const border=lib.entry('border-transport'),places=new Map();
  for(const bay of [0,1]){
    const site=border.transport.sites.find(s=>s.bay===bay);
    if(!site)continue;
    const {station}=await stationRecord(site.address,false,lib.persistence==='file');
    for(const upper of [false,true]){
      const name='Bay '+bay+' projector · '+(upper?'upper':'service')+' landing';
      let mark=lib.marks().find(m=>m.name===name && m.sceneId===border.id && m.edgeId===border.edge.id);
      if(!mark)mark=await lib.saveMark({world:lib.world.key,sceneId:border.id,plotId:border.plotId,
        edgeId:border.edge.id,station:station.address.key,group:'service',label:name,pose:landing(station,upper),fov:horizontalFov,verifiedPassage:true},name);
      places.set(bay+'/'+(upper?'upper':'service'),mark);
    }
  }
  const display=params.get('display')==='native'?'native-display':'quality';
  app.renderer.spatialUpscaling=display;document.getElementById('spatialUpscaler').value=display;
  app.setState({...app.getState(),time:trip.meta.day.time,playing:false,quality:1,fov:horizontalFov,
    clouds:false,cavityHaze:0,weatherStrength:0,atmosphere:0});
  if(params.has('bay')){
    const mark=places.get(params.get('bay')+'/'+(params.get('deck')==='upper'?'upper':'service'));
    if(!mark)throw Error('This district has no such projector landing.');
    return ()=>window.SphereStageFrame.returnToPlace(mark);
  }
  return enterMill;
}
