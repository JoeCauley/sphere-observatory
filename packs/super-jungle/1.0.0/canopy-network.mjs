import {stationHash} from '../../border-transport/0.10.0/district.mjs';

const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const mix=(a,b,t)=>a.map((n,i)=>n+(b[i]-n)*t);
const xy=t=>[t.local.eastM,t.local.northM];
function roundCorners(points){
  const line=[points[0]];
  for(let i=1;i<points.length-1;i++){
    line.push(mix(points[i-1],points[i],.78),mix(points[i],points[i+1],.22));
  }
  line.push(points.at(-1));return line;
}

function selectSupports(trees,fallen){
  const root=xy(fallen),pairs=[];
  for(const a of trees)for(const b of trees){
    if(a===b||b.heightM<31||a.heightM>b.heightM)continue;
    const p=xy(a),q=xy(b),span=distance(p,q),near=distance(mix(p,q,.5),root);
    if(span<23||span>48||near<26||near>112)continue;
    const score=near+.95*Math.abs(span-32)-.28*(b.heightM-a.heightM);
    pairs.push({a,b,span,score});
  }
  return pairs.sort((a,b)=>a.score-b.score||a.a.id.localeCompare(b.a.id));
}

// A network lives in the chart of its two actual hosts. All physical features use the
// same metre coordinates. East/north addresses are derived only after choosing the forks.
export function growCanopy(trees,fallen){
  for(const pair of selectSupports(trees,fallen)){
    const {a,b,span:d}=pair,p=xy(a),q=xy(b),root=xy(fallen);
    const axis=[(q[0]-p[0])/d,(q[1]-p[1])/d],perp=[-axis[1],axis[0]];
    if((root[0]-p[0])*perp[0]+(root[1]-p[1])*perp[1]<0){perp[0]*=-1;perp[1]*=-1;}
    const id=a.id+'~'+b.id,rnd=feature=>stationHash(id+'/'+feature)/4294967296;
    const chart=(u,v)=>[p[0]+axis[0]*u+perp[0]*v,p[1]+axis[1]*u+perp[1]*v];
    const forkH=Math.min(a.heightM*.48,10.4+1.05*rnd('lower fork'));
    const crownH=Math.min(b.heightM*.64,20.4+1.65*rnd('upper fork'));
    const bow=.93+.24*rnd('growth around light'),wide=.95+.18*rnd('downward limb');
    const A=[2.7,0],B=[d-2.7,0],C=[d+3,2],middle=[d*.5,0];
    // The growing tips touch down well away from the upright cores. Circumferential
    // growth provides horizontal run for both lifts and a separate descent.
    const inward=Math.cos(b.phase)*axis[0]+Math.sin(b.phase)*axis[1]<0;
    const tip=[root[0]+fallen.lengthM*Math.cos(fallen.angle),root[1]+fallen.lengthM*Math.sin(fallen.angle)];
    const bank=chart(...middle),towardBank=distance(tip,bank);
    const landing=mix(tip,bank,Math.min(.42,9/towardBank)),delta=landing.map((x,i)=>x-p[i]);
    const toe=[delta[0]*axis[0]+delta[1]*axis[1],delta[0]*perp[0]+delta[1]*perp[1]];
    const fork=inward?[B,[d-3.5,-8],[d+7,-19*bow],[d+20,-24*bow],[d+33,-16],[d+35,-3],[d+22,1],[d+17,13],[d+8,12],C]
      :[B,[d-3.35,-7],[d+9,-16*bow],[d+21,-12*bow],[d+25,1],[d+18,13],[d+9,12],C];
    const routes=[
      ['ascending root',[[d*.31,15],[-4,19],[-16*bow,15],[-21*bow,2],[-16*bow,-12],[-5,-15],[2,-7],A],0,forkH,1.70],
      ['lodged bough',[A,middle,B],forkH,forkH,1.82],
      ['fork climb',fork,forkH,crownH,1.55],
      ['descending limb',[C,[d+6,14],[d+15,24],[d+32*wide,26],[d+44*wide,13],[d+46*wide,-2],[d+54*wide,-3],[d+60*wide,9],[d+56*wide,24],[d+43*wide,38],[d+28,42],toe],crownH,0,1.66]
    ];
    const paths=[];
    for(const [name,points,low,high,halfWidth] of routes){
      const shape=name==='lodged bough'?points:roundCorners(roundCorners(points));
      const lengths=[0];for(let i=1;i<shape.length;i++)lengths.push(lengths[i-1]+distance(shape[i],shape[i-1]));
      const length=lengths.at(-1),grade=Math.abs(high-low)/length;
      if(grade>.245)break;
      paths.push({id:id+'/'+name,name,halfWidth,length,grade,nodes:shape.map(([u,v],i)=>{
        const [x,z]=chart(u,v);return [x,low+(high-low)*lengths[i]/length,z];
      })});
    }
    if(paths.length!==4)continue;
    const pool=chart(middle[0]+2.25,3.90),crown=chart(...C);
    const entrance=chart(middle[0],14),exit=chart(middle[0]+(inward?2.1:0),inward?-17:-14);
    const vaults=inward?[-8,-3.8,1.4,9.3]:[-5.8,-.9,9.3];
    const hosts=[a,b].map((t,i)=>({id:t.id,local:xy(t),height:t.heightM,phase:t.phase,radius:t.radiusM,
      lower:chart(...(i?B:A)),crown:i?crown:null}));
    return {id,origin:p,axis,perp,span:d,hosts,paths,vaults,habit:inward?'outward double fork':'open spiral',groundReturn:[landing,entrance],bank,pool,crown,entrance,exit,forkH,crownH,
      apertures:[chart(middle[0],7),chart(middle[0],-7)],
      seed:stationHash(id+'/epiphytes'),datum:chart(middle[0],0)};
  }
  return null;
}
