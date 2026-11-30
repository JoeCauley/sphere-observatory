// Select a continuous walk from the occupied patch of ground to open sky.
// Queries use the streamed collision triangles, including the underside of every limb.
export function insideWarren(g,p){
  const dx=p.eastM-g.bank[0],dz=p.northM-g.bank[1],u=dx*g.axis[0]+dz*g.axis[1],v=dx*g.perp[0]+dz*g.perp[1];
  return Math.abs(u)<g.span*.29&&v>g.vaults[0]-1.8&&v<g.vaults.at(-1)+1.8;
}

export function findOpening(origin,perp,groundAt,headroom,clearStep){
  if(headroom(origin))return {...origin};
  const heading=Math.atan2(perp[1],perp[0]),candidates=[];
  for(const turn of [0,Math.PI,.31,-.31,Math.PI+.31,Math.PI-.31,.63,-.63,Math.PI+.63,Math.PI-.63,Math.PI/2,-Math.PI/2]){
    const a=heading+turn,dx=Math.cos(a),dz=Math.sin(a);let previous=origin;
    for(let distance=1;distance<=32;distance++){
      const eastM=origin.eastM+dx*distance,northM=origin.northM+dz*distance;
      const p={...origin,eastM,northM,altitudeM:groundAt(eastM,northM)+1.7};
      if(Math.abs(p.altitudeM-previous.altitudeM)>.53||!clearStep(previous,p))break;
      previous=p;
      if(distance>2&&headroom(p)){candidates.push({distance,p});break;}
    }
  }
  return candidates.sort((a,b)=>a.distance-b.distance)[0]?.p??null;
}
