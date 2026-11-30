import fs from 'node:fs';
import {sites,tileWidth,tileSpanM,bakeSite} from '../surface-survey.mjs';
const out=new URL('../assets/surface-survey/',import.meta.url);
fs.mkdirSync(out,{recursive:true});
const records=[];
for(const site of sites){
  const {rgba,mean}=bakeSite(site);
  fs.writeFileSync(new URL(site.id+'.rgba',out),rgba);
  records.push({id:site.id,pack:site.pack??site.id,center:site.center,spanM:site.spanM??tileSpanM,width:tileWidth,mean,...(site.station?{world:site.world,plot:site.plot,station:site.station,roots:site.roots}:{})});
}
fs.writeFileSync(new URL('survey.json',out),JSON.stringify(records,null,2)+'\n');
