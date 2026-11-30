// Select a continuous walk from the occupied patch of ground to open sky.
// Queries use the streamed collision triangles, including the underside of every limb.
export function insideWarren(g,p){
  const dx=p.eastM-g.bank[0],dz=p.northM-g.bank[1],u=dx*g.axis[0]+dz*g.axis[1],v=dx*g.perp[0]+dz*g.perp[1];
  return Math.abs(u)<g.span*.29&&v>g.vaults[0]-1.8&&v<g.vaults.at(-1)+1.8;
}

export function findOpening(origin,perp,groundAt,headroom,clearStep,doors=[]){
  if(headroom(origin))return {...origin};
  const heading=Math.atan2(perp[1],perp[0]),candidates=[];
  const rays=[0,Math.PI,.31,-.31,Math.PI+.31,Math.PI-.31,.63,-.63,Math.PI+.63,Math.PI-.63,Math.PI/2,-Math.PI/2].map(turn=>[heading+turn,32]);
  // A steep bank can block both perpendicular lines. The visible room openings
  // provide two additional bearings, still checked against rendered wood and soil.
  for(const [x,z] of doors){
    const dx=x-origin.eastM,dz=z-origin.northM,distance=Math.hypot(dx,dz);
    if(distance>0&&distance<=32)rays.push([Math.atan2(dz,dx),distance]);
  }
  for(const [a,length] of rays){
    const dx=Math.cos(a),dz=Math.sin(a),steps=Math.ceil(length/.25);let previous=origin;
    for(let i=1;i<=steps;i++){
      const distance=length*i/steps,eastM=origin.eastM+dx*distance,northM=origin.northM+dz*distance;
      const p={...origin,eastM,northM,altitudeM:groundAt(eastM,northM)+1.7};
      if(Math.abs(p.altitudeM-previous.altitudeM)>.30||!clearStep(previous,p))break;
      previous=p;
      if(distance>2&&headroom(p)){candidates.push({distance,p});break;}
    }
  }
  return candidates.sort((a,b)=>a.distance-b.distance)[0]?.p??null;
}
