import assert from 'node:assert/strict';
import {districtFor} from '../packs/border-transport/0.10.0/survey.mjs';
import {generateStation} from '../packs/border-transport/0.10.0/station.mjs';
import {move,walker} from '../packs/border-transport/0.10.0/motion.mjs';
import {commissioned,projector,landing,contributions,meter,addProjector} from '../packs/border-transport/0.10.0/projector.mjs';
import {borderEnvironment} from '../packs/border-transport/0.10.0/environment.mjs';
import {mesh} from '../packs/border-transport/0.10.0/view.mjs';
const d=districtFor('sphere-ed6a59ab491a9a08','r10c0','r10c1',149597870700),report=[];
for(const b of d.sites.filter(commissioned)){
 const s=generateStation(b.address),p=projector(s),st=landing(s),upper=landing(s,true);
 const chart=q=>[q.eastM-s.address.chainageM,q.altitudeM,q.northM+s.widthM/2];
 assert.equal(borderEnvironment(d,s,st).air,'vacuum');
 assert(contributions(p,chart(st),[0,1,0]).coverage>.98);
 assert.equal(contributions(p,chart(upper),[0,1,0]).coverage,0);
 assert.equal(contributions(p,chart(st),[0,1,0],.25).coverage,0);
 assert.equal(contributions(p,chart(st),[0,-1,0]).coverage,0);
 const head=p.heads[0],u=3,limit=head.y+head.slope*u+head.thickness*.5;
 const edgeHeight=d=>[p.x+head.x+u*head.skew,p.y+limit-d,p.z+head.z-u];
 const onset=[0,.02,.1,.4].map(depth=>contributions(p,edgeHeight(depth),[0,1,0]).coverage);
 assert(onset.every((value,i)=>!i || value>=onset[i-1]));
 assert(onset[1]<.02 && onset[3]>onset[2],'A grazing optical chord must enter continuously');
 const left=meter(p,chart(st)),right=meter(p,[p.x+p.span*.47,st.altitudeM,p.z+7]);
 assert(right.heads[1]>left.heads[1]);
 let at=st;
 for(const end of [[p.x,p.z+7],[p.x,p.z+14+p.run]]){
   for(let i=0;i<600;i++){
     const e=end[0]+s.address.chainageM-at.eastM,n=end[1]-s.widthM/2-at.northM,dist=Math.hypot(e,n);
     if(dist<.02)break;
     const step=Math.min(.12,dist)/dist,w=move(s,d,at,walker,e*step,n*step,0,0,0);
     assert(!w.blocked,w.blocked);at=w.pose;
   }
 }
 assert(Math.abs(at.altitudeM-upper.altitudeM)<.002);
 const full=mesh(true);addProjector(full,s,true);
 assert(full.data.length>18000 && full.data.every(Number.isFinite));
 report.push({bay:b.bay,stationSpan:s.widthM,headSpacing:p.heads[1].x-p.heads[0].x,
   faces:(full.data.length-6)/18,climbM:at.altitudeM-st.altitudeM,firstMeter:left.heads,lastMeter:right.heads});
}
assert.equal(report.length,2);assert.notEqual(report[0].headSpacing,report[1].headSpacing);
console.log(JSON.stringify(report,null,2));
