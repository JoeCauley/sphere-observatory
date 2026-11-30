(function(){
 'use strict';const M=SphereMath,W=SphereMeadowWind,$=id=>document.getElementById(id);
 let displayedWind=null;
 const displayedPhase=()=>displayedWind&&displayedWind.meadow===state.meadow?displayedWind.phase:undefined;
 const snapshot=()=>W.snapshot(state,displayedPhase());
 let lastPreviewDraw=-Infinity,previewFps=60,frameCount=0,fpsStart=performance.now(),measuredFps=0;
 let state=M.defaultState(),renderer,dirty=true,capturing=!!$('sceneLoading'),last=performance.now(),hudTime=0,renderCost=0,toastTimer,keys=new Set(),drag=null,verticalFlight=null;
 let viewRevision=0;
 function requestDraw(){dirty=true;viewRevision++;}
 const speedKey='sphere-flight-speed-v1';
 let speedChoice=null;
 try{
  const saved=JSON.parse(localStorage.getItem(speedKey));
  if(typeof saved?.autoSpeed==='boolean' && Number.isFinite(saved.speed) && saved.speed>=.001 && saved.speed<=3e7)
   speedChoice={autoSpeed:saved.autoSpeed,speed:saved.speed};
 }catch{}
 function preferredSpeed(next){return Object.assign(next,speedChoice);}
 function chooseFlightSpeed(autoSpeed,speed=state.speed){
  if(!Number.isFinite(speed)||speed<.001||speed>3e7)return;
  speedChoice={autoSpeed,speed};preferredSpeed(state);
  try{localStorage.setItem(speedKey,JSON.stringify(speedChoice));}catch{}
  SphereTravel.reset();sync();
 }
 preferredSpeed(state);
 const viewport=$('viewport'),canvas=$('view'),previewQuality=new SpherePreviewQuality();
 let travelHold=false,localInspection=null;
 const localLocked=()=>!!localInspection?.isActive();
 const localNotice=()=>toast('Use Return to leave this local inspection before changing the view.');
 function navigationIntent(){window.dispatchEvent(new Event('sphere-user-navigation-intent'));}
 try{const saved=Number(localStorage.getItem('sphere-preview-fps'));if([15,30,60].includes(saved))previewFps=saved;}catch{}
 $('previewFps').value=String(previewFps);$('previewFps').onchange=()=>{previewFps=Number($('previewFps').value);try{localStorage.setItem('sphere-preview-fps',String(previewFps));}catch{}dirty=true;};
 try{renderer=new SphereRenderer(canvas,window.SpherePreparedProgram);}catch(e){$('error').hidden=false;$('error').textContent=e.message;return;}
 const actions=document.querySelector('.view-actions'),tools=document.createElement('div'),keyboardMap=document.createElement('div');tools.className='view-tools';keyboardMap.className='keyboard-map';keyboardMap.setAttribute('aria-label','Keyboard controls');keyboardMap.innerHTML='<span class="keyboard-map-title">FLIGHT CONTROLS</span><div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><span>fly</span></div><div><kbd>Q</kbd><kbd>E</kbd><span>down / up</span><kbd>Z</kbd><kbd>X</kbd><span>turn</span></div><small>Shift · fast&nbsp;&nbsp; Space · shades</small>';actions.replaceWith(tools);tools.append(actions,keyboardMap);const controlStyle=document.createElement('style');controlStyle.textContent='.view-tools{display:flex;flex-direction:column;align-items:flex-end;gap:8px}.keyboard-map{padding:8px 10px;border:1px solid #ffffff22;border-radius:3px;background:#10182055;color:#e7e9e7;font-size:9px;line-height:1.8;letter-spacing:.2px;text-align:right;text-shadow:0 1px 8px #000;pointer-events:none;white-space:nowrap}.keyboard-map-title{display:block;color:#aeb9b8;font-size:8px;letter-spacing:1.4px;margin-bottom:2px}.keyboard-map kbd{display:inline-flex;align-items:center;justify-content:center;min-width:15px;height:15px;margin-left:3px;border:1px solid #ffffff55;border-radius:2px;background:#ffffff0b;color:#f0f2ef;font:9px/1 monospace}.keyboard-map span:not(.keyboard-map-title){margin-left:5px;color:#c8d0ce}.keyboard-map small{display:block;color:#aeb9b8;font-size:8px}.view-top{align-items:flex-start}@media(max-width:760px){.keyboard-map{font-size:8px;padding:6px 8px}.keyboard-map kbd{min-width:13px;height:13px;font-size:8px}}';document.head.append(controlStyle);
 function clearFlightKeys(){keys.clear();verticalFlight=null;}
 function toast(message){$('toast').textContent=message;$('toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),4500);}
 const distance=v=>Number.isNaN(v)?'Support unavailable':!Number.isFinite(v)?'Beyond the shell':Math.abs(v)<1?(v*1000).toLocaleString(undefined,{maximumFractionDigits:1})+' m':v>=1e6?(v/1e6).toFixed(3)+' million km':v.toLocaleString(undefined,{maximumFractionDigits:1})+' km';
 const timeLabel=v=>{const sign=v<0?'−':'',s=Math.floor(Math.abs(v));return sign+[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(x=>String(x).padStart(2,'0')).join(':');};
 const transforms={radius:1e6,breachDiameter:1e6};
 const fields=['radius','starRadius','luminosity','breachEnabled','breachDiameter','breachLat','breachLon','breachRoughness','surfaceStyle','shadeEnabled','shadeAltitude','shadeDiameter','shadeOffset','shadeDamage','shadeSpeed','shellshine','atmosphere','seed','starfield','fov','speed','projection','viewMode','grid','exposure','timeRate','quality'];
 function updateOutput(){$('starScale').textContent=new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(state.starRadius)+' km radius = '+new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(state.starRadius*2)+' km across';for(const k of ['fov','exposure','shellshine','atmosphere','shadeOffset','shadeDamage','breachRoughness']){const el=$(k+'Value');if(!el)continue;el.textContent=k==='fov'?state.fov+'°':k==='exposure'?state.exposure.toFixed(1)+' stops':k==='shadeOffset'?state.shadeOffset.toFixed(2)+' radii':Math.round(state[k]*100)+'%';}}
 const addressFields=['cameraLat','cameraLon','cameraAltitude'];
 let addressDraft=false,lastAddress='';
 function resumeAddress(){addressDraft=false;lastAddress='';syncCameraFields();}
 for(const id of addressFields)$(id).addEventListener('input',()=>{addressDraft=true;});
 const atlasCoordinates=s=>s.layoutVersion===2 && s.collection && !!window.SphereWorld;
 function syncCameraFields(){
  if(addressDraft)return;
  const local=window.SphereStageFrame?.livePosition(state),p=local??state.position;
  const atlas=atlasCoordinates(state)?SphereWorld.coordinates(M.norm(p),state):null;
  const ll=atlas?[M.degrees(atlas.lat),M.degrees(atlas.lon)]:M.latlon(p);
  const values=[ll[0].toFixed(atlas?12:7),ll[1].toFixed(atlas?12:7),(state.radius-M.length(p)).toFixed(atlas?6:3)];
  const key=values.join('/')+'/'+state.radius;
  if(key===lastAddress)return;lastAddress=key;
  addressFields.forEach((id,i)=>{$(id).value=values[i];});
  if(atlas)$('cameraAltitude').removeAttribute('min');
  else $('cameraAltitude').min=state.layoutVersion===2?.001:1;
  $('cameraAltitude').max=state.layoutVersion===2?state.radius:state.radius-state.starRadius*1.02;
 }
 function sync(){for(const k of fields){const el=$(k);if(el.type==='checkbox')el.checked=state[k];else {const value=String(state[k]/(transforms[k]||1));if(el.tagName==='SELECT'){const str=typeof state[k]==='string'?state[k]:value;if(![...el.options].some(o=>o.value===str)){const op=document.createElement('option');op.value=str;op.textContent=str+' · custom';el.append(op);}el.value=str;}else el.value=value;}}
  syncCameraFields();updateOutput();$('timeSlider').value=M.clamp(state.time,state.collection?-259200:-36000,state.collection?259200:36000);$('play').textContent=state.playing?'Ⅱ':'▶';$('stateIndicator').textContent=state.playing?'RUNNING':'PAUSED';$('wholeArea').textContent=(state.radius/M.AU).toFixed(3)+' AU radius';document.querySelector('.panel-foot span').textContent=(Math.pow(state.radius/6371,2)/1e6).toFixed(1)+' million Earth surfaces';requestDraw();hudTime=0;window.dispatchEvent(new Event('sphere-state-synced'));
 }
 window.addEventListener('sphere-control-tab',e=>{if(e.detail==='camera')syncCameraFields();});
 for(const k of fields){const el=$(k);el.addEventListener(el.type==='range'?'input':'change',()=>{
  if(localLocked()){localNotice();sync();return;}const before=structuredClone(state);let value=el.type==='checkbox'?el.checked:el.tagName==='SELECT'&&['projection','viewMode','surfaceStyle'].includes(k)?el.value:Number(el.value)*(transforms[k]||1);
  if(k==='speed'){chooseFlightSpeed(false,value);return;}
  if(k==='timeRate')W.rate(state,value);else state[k]=value;
  if(k==='radius')state.position=M.mul(before.position,value/before.radius);
  try {const wasPlaying=state.playing;state=M.validate(state);state.playing=wasPlaying;if(displayedWind)displayedWind.meadow=state.meadow;}
  catch(e){state=before;sync();toast(e.message);return;}
  updateOutput();requestDraw();window.dispatchEvent(new Event('sphere-world-changed'));if(k==='radius'||k==='speed')sync();if(k==='projection')toast(value==='panorama'?'360° panorama: poles stretch in this flat projection.':'Photographic perspective restored.');
 });}
 document.querySelectorAll('summary .toggle').forEach(el=>el.addEventListener('click',e=>e.stopPropagation()));
 function setLook(f,up=[0,1,0]){if(localLocked()){localNotice();return;}const b=M.basis(f,up);state.forward=b.f;state.up=b.u;dirty=true;}
 function autoLevelIfNearSurface(){const changed=SphereInspection.level(state,1000);dirty=dirty||changed;return changed;}
 let integratingMovement=false,poseChanged=false;
 function moved(){if(integratingMovement){poseChanged=true;return;}const location=window.SphereJourney?.current();if(location)$('viewTitle').textContent=location.title;window.dispatchEvent(new Event('sphere-pose-updated'));window.dispatchEvent(new Event('sphere-view-changed'));}
 function buildPreset(input,name,{stage=false}={}){const next=stage?M.defaultState():structuredClone(input),look=(f,up=[0,1,0])=>Object.assign(next,{forward:M.basis(f,up).f,up:M.basis(f,up).u});
  Object.assign(next,{walkMode:false,walkSurface:false,walkPosition:null,siteId:'',siteAnchor:null,shadeAttachment:null});
  if(name==='interior'){next.position=[0,0,next.radius*.5];look([0,0,1]);next.fov=105;}
  if(name==='breach'){const n=M.axis(next.breachLat,next.breachLon);next.position=M.mul(n,next.radius*.60);look(n);next.fov=100;next.speed=100000;}
  if(name==='shade'){next.position=[0,0,next.radius-300];next.shadeOffset=0;look([-.65,0,-1]);next.fov=95;next.speed=1000;next.exposure=.7;}
  if(name==='dawn'){next.position=[0,0,next.radius-1];next.shadeOffset=1;look([.24,.07,-1]);next.fov=100;next.atmosphere=1;next.exposure=.2;next.speed=10;}
  if(!stage){const pose={position:next.position,forward:next.forward,up:next.up,walkMode:false,walkSurface:false,walkPosition:null,siteId:'',siteAnchor:null,shadeAttachment:null};Object.assign(next,input,pose);}else for(const k of ['antialias','shadowSamples','stationSamples','quality'])next[k]=input[k];return next;
 }
 function preset(name,{stage=false}={}){return SphereJourney.travel.request({type:stage?'saved':'place',title:({interior:'The interior',breach:'The breach',shade:'Under the shade',dawn:'First light'})[name],resolve:s=>buildPreset(s,name,{stage})});}
 document.querySelectorAll('[data-preset]').forEach(el=>el.addEventListener('click',()=>preset(el.dataset.preset)));
 document.querySelectorAll('[data-turn]').forEach(el=>el.onclick=()=>{if(capturing)return;const b=M.basis(state.forward,state.up),axis=el.dataset.turn==='yaw'?b.u:el.dataset.turn==='pitch'?b.r:b.f,angle=M.radians(Number($('rotationStep').value))*Number(el.dataset.sign);setLook(M.rotate(b.f,axis,angle),M.rotate(b.u,axis,angle));moved();});
 $('levelCamera').onclick=()=>{if(capturing)return;const up=SphereInspection.surface(state).up;if(Math.abs(M.dot(up,state.forward))>.999){toast('Looking almost straight up or down: use Roll to choose an orientation.');return;}setLook(state.forward,up);moved();};
 $('faceSurface').onclick=()=>{setLook(M.norm(state.position));moved();};$('faceStar').onclick=()=>{setLook(M.mul(M.norm(state.position),-1));moved();};
 $('inspectBelow').onclick=()=>{setLook(M.norm(state.position));moved();toast('Looking toward the nearby surface. Detail follows the distance to what you see.');};
 $('moveCamera').onclick=async()=>{
  const [lat,lon,alt]=addressFields.map(id=>$(id).valueAsNumber);
  if(![lat,lon,alt].every(Number.isFinite)||Math.abs(lat)>90||Math.abs(lon)>180||(!atlasCoordinates(state)&&alt<.001)||alt>state.radius){toast('Choose a valid latitude, longitude and shell-relative altitude.');return;}
  const target=s=>M.mul(atlasCoordinates(s)?SphereWorld.direction(M.radians(lat),M.radians(lon),s):M.axis(lat,lon),s.radius-alt);
  if(atlasCoordinates(state)&&alt<.0017&&!window.SphereStageFrame?.supportsLowAddress({...state,position:target(state)})){
   toast('That altitude is below the accessible surface at these coordinates.');return;
  }
  if(window.SphereStageFrame?.showMain()===false)return;
  addressDraft=false;lastAddress='';
  await SphereJourney.travel.request({type:'place',title:'Exact shell address',resolve:input=>({...input,position:target(input),walkMode:false,walkSurface:false,walkPosition:null,siteId:'',siteAnchor:null,shadeAttachment:null})});
  if(M.length(M.sub(state.position,target(state)))<.0001)await window.SphereStageFrame?.enterAtAddress(state);
 };
 function setPlaying(value){if(value&&localLocked()){localNotice();return;}W.playback(state,value,displayedPhase());sync();}
 $('play').onclick=()=>setPlaying(!state.playing);$('resetTime').onclick=()=>{if(localLocked()){localNotice();return;}SphereInspection.setTime(state,0);W.scrub(state);displayedWind=null;sync();};
 $('timeSlider').oninput=e=>{if(localLocked()){localNotice();sync();return;}SphereInspection.setTime(state,Number(e.target.value));W.scrub(state);displayedWind=null;sync();};
 $('togglePanel').onclick=()=>{document.body.classList.toggle('panel-hidden');dirty=true;};

 $('helpButton').addEventListener('click',clearFlightKeys);
 viewport.addEventListener('pointerdown',e=>{if(e.target!==canvas)return;viewport.focus({preventScroll:true});drag={x:e.clientX,y:e.clientY,id:e.pointerId};canvas.setPointerCapture(e.pointerId);});
 canvas.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;if(dx||dy)navigationIntent();if(travelHold||localLocked()){if(localLocked())localNotice();return;}const b=M.basis(state.forward,state.up),yaw=-dx*.003,pitch=-dy*.003;let f=M.rotate(b.f,b.u,yaw),r=M.norm(M.cross(f,b.u));f=M.rotate(f,r,pitch);state.up=M.norm(M.rotate(b.u,r,pitch));state.forward=M.norm(f);moved();dirty=true;});
 canvas.addEventListener('pointerup',()=>drag=null);canvas.addEventListener('lostpointercapture',()=>drag=null);
 viewport.addEventListener('wheel',e=>{if(e.target!==canvas)return;e.preventDefault();chooseFlightSpeed(false,M.clamp(state.speed*Math.exp(-e.deltaY*.0015), .001,3e7));},{passive:false});
 function keyboardLook(dt){
  const yaw=(Number(keys.has('KeyZ')||keys.has('ArrowLeft'))-Number(keys.has('KeyX')||keys.has('ArrowRight')))*dt*Math.PI/4;
  const pitch=(Number(keys.has('ArrowUp'))-Number(keys.has('ArrowDown')))*dt;
  if(!yaw&&!pitch)return;
  const b=M.basis(state.forward,state.up),normal=state.walkMode?SphereInspection.surface(state).up:b.u;
  const ahead=M.rotate(b.f,normal,yaw),right=M.rotate(b.r,normal,yaw);
  const limit=1.49-Math.abs(Math.asin(M.clamp(M.dot(ahead,normal),-1,1)));
  const angle=pitch*M.dot(ahead,normal)>0?Math.sign(pitch)*Math.min(Math.max(0,limit),Math.abs(pitch)):pitch;
  setLook(M.rotate(ahead,right,angle),M.rotate(M.rotate(b.u,normal,yaw),right,angle));moved();
 }
 function takeoff(){if(SphereTravel.takeoff(state)){verticalFlight=SphereInspection.surface(state).up;keys.delete('Space');dirty=true;sync();$('viewTitle').textContent='Lifting off';toast('Lifting off. E climbs; W flies forward.');return true;}return false;}
 window.addEventListener('keydown',e=>{if($('guide').open||/INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName))return;
  if(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','KeyZ','KeyX'].includes(e.code)||(e.code==='Space'&&state.walkMode)){navigationIntent();if(travelHold||localLocked()){if(localLocked())localNotice();return;}}
  if(e.code==='KeyF'&&!e.repeat&&!state.walkMode&&state.layoutVersion===2&&state.collection&&state.geometryDetail){
   e.preventDefault();if(travelHold||localLocked()||window.sphereStageCovered)return;
   const height=SphereLanding.heightAboveGround(state),q=M.norm(state.position);
   if(height>=0&&height<=.005&&state.shadeAttachment===null&&!M.inBreach(q,state)&&!SphereCollection.missing(q,state)){
    SphereLanding.enter(state,state.position,{grounded:true});dirty=true;sync();moved();
   }else toast('Descend to within 5 m of the ground to walk.');
   return;
  }
  if((e.code==='KeyE'||e.code==='KeyQ')&&!keys.has('KeyE')&&!keys.has('KeyQ')){const axis=SphereInspection.surface(state).up;verticalFlight=M.length(axis)>.5?axis:state.up.slice();}
  if(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','KeyZ','KeyX','ShiftLeft','ShiftRight','Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){keys.add(e.code);e.preventDefault();}
  if((e.code==='KeyE'||e.code==='Space')&&keys.has('KeyE')&&keys.has('Space')){takeoff();return;}
  if(e.code==='KeyH')document.body.classList.toggle('clean');
  if(e.code==='Space'&&!state.walkMode&&!SphereTravel.lifting&&!e.repeat)setPlaying(!state.playing);
 });
 window.addEventListener('keyup',e=>{keys.delete(e.code);if(!keys.has('KeyE')&&!keys.has('KeyQ'))verticalFlight=null;});window.addEventListener('blur',()=>{clearFlightKeys();drag=null;});document.addEventListener('visibilitychange',()=>{clearFlightKeys();last=performance.now();dirty=true;});
 new ResizeObserver(()=>dirty=true).observe(viewport);
 window.addEventListener('sphere-light-ready',requestDraw);window.addEventListener('sphere-texture-ready',requestDraw);window.addEventListener('pagehide',()=>renderer.dispose());
 let bookmarks=[];try{const stored=JSON.parse(localStorage.getItem('sphere-bookmarks-v1')||'[]');if(Array.isArray(stored))bookmarks=stored.filter(x=>typeof x.name==='string'&&x.state).slice(0,50);}catch{}
 function storeBookmarks(){try{localStorage.setItem('sphere-bookmarks-v1',JSON.stringify(bookmarks));}catch{toast('Browser storage is unavailable. Export a scene file to keep this view.');}}
 function showBookmarks(){const box=$('bookmarks');box.replaceChildren();for(let i=0;i<bookmarks.length;i++){const row=document.createElement('div');row.className='bookmark-row';const go=document.createElement('button');go.className='secondary';go.textContent=bookmarks[i].name;go.onclick=()=>SphereJourney.visit(bookmarks[i].state,bookmarks[i].name);const del=document.createElement('button');del.className='quiet';del.textContent='×';del.setAttribute('aria-label','Delete '+bookmarks[i].name);del.onclick=()=>{bookmarks.splice(i,1);storeBookmarks();showBookmarks();};row.append(go,del);box.append(row);}}
 $('saveBookmark').onclick=()=>{const name=$('bookmarkName').value.trim()||$('viewTitle').textContent;if(bookmarks.length>=50){toast('You have 50 viewpoints. Export some scenes or remove an old viewpoint.');return;}bookmarks.push({name,state:snapshot()});storeBookmarks();showBookmarks();toast('Viewpoint saved in this browser.');};
 function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
 const assumptions={collection:'Optional Collection study v1: three prescribed shade routes, 18 intact/12 surviving shades with selectable planar disk, square, curved spherical-cap or trimmed-cap geometry, six analytic elliptical wounds, two stellar-service rings. Layout is provisional. ShellShine uses 192 equal-area samples of macro albedo and direct light, one diffuse bounce with adjustable strength. Direct occlusion uses seven or nineteen shared stellar samples without the station, or a selectable 19/64/128/256 common sample set with the station enabled, with receiver self-exclusion. Trimmed caps have planar side cuts parallel to travel; the width is adjustable. On supported GPUs, linear half-float radiance is filtered before exposure and SDR tone mapping. Unsupported GPUs retain display-colour supersampling. In the designed layout, Smooth edges integrates eight subpixel primary rays near analytic Shade boundaries before the local geometry and volume passes. Other pixels keep their centre ray; geometric depth also remains centre sampled. An optional contrast-directed display filter can soften fine detail. Construction texture pitches are fixed in kilometres and filtered with footprint. Surface detail, haze, shade penumbrae and damage are approximate. No mirror delivery, concealment, ablation, orbital evolution or light travel time is simulated.',geometry:'Analytic inner sphere and star; spherical-cap breach with optional defined fractured edge; thin planar shade with optional circular notch. CPU double precision; normalized GPU highp float with stable near-shell root and camera-relative shade coordinates.',lighting:'Direct stellar illumination with sampled shade penumbra. Original studies use uniform fill; Collection study uses a sampled macro-albedo first-bounce estimate with user strength. Approximate local atmospheric scattering only. No solved global multiple scattering or calibrated photometry.',surface:'Three finite generated biome texture tiers (256 / 16 / 1 km tiles), blended by visible surface distance near 1000 / 100 / 10 km with footprint filtering. Deterministic regional atlas with filtered, world-anchored detail bands (or legacy albedo) on a smooth shell; no local relief, populated worlds or detailed terrain.',dynamics:'Free camera; prescribed straight shade pass. Artificial gravity, support, containment and propulsion assumed. No orbit, climate or material-strength model.',stars:'External stars are illustrative and fixed, not an astronomical catalogue.'};
 function record(extra={}){return M.sceneRecord(snapshot(),{application:'The Sphere Observatory '+(window.SphereBuild?.version||'1.8.0'),build:window.SphereBuild||{status:'unverified local build'},location:window.SphereJourney?.current(),title:$('captureTitle')?.value||$('viewTitle').textContent,units:'kilometres, seconds, degrees; luminosity in solar units',assumptions,...extra});}
 $('saveScene').onclick=()=>download(new Blob([JSON.stringify(record(),null,2)],{type:'application/json'}),'sphere-scene.json');
 $('loadScene').onclick=()=>$('sceneFile').click();$('sceneFile').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>1000000)throw Error('Scene files must be smaller than 1 MB.');const parsed=JSON.parse(await file.text());if(parsed.format!=='sphere-observatory'||parsed.version!==1)throw Error('This file is not a supported Sphere scene.');const imported=M.validate(parsed.state);await SphereJourney.visit(imported,parsed.location?.title||'Imported viewpoint');}catch(err){toast('Could not import: '+err.message);}finally{e.target.value='';}};
 let captureController=null;
 const captureStatus=(phase,message)=>window.dispatchEvent(new CustomEvent('sphere-capture-status',{detail:{state:phase,message}}));
 async function capture({projection}={}){if(capturing||travelHold){toast('Finish the current travel or capture first.');return;}capturing=true;captureController=new AbortController();const signal=captureController.signal,button=$('capture');button.disabled=true;clearFlightKeys();const snapshot=W.snapshot(state,displayedPhase());snapshot.playing=false;if(projection)snapshot.projection=projection;const width=Number($('exportSize').value),height=Math.round(width/(snapshot.projection==='panorama'?2:16/9)),identity=window.SphereJourney?.current(),title=$('captureTitle')?.value||identity?.title;
  captureStatus('preparing','Preparing complete frame…');const check=()=>{if(signal.aborted)throw new DOMException('Capture cancelled.','AbortError');};
  try{await new Promise(resolve=>requestAnimationFrame(resolve));check();if(width>renderer.gl.getParameter(renderer.gl.MAX_RENDERBUFFER_SIZE))throw Error('That resolution is above this GPU’s limit. Choose a smaller photograph.');await renderer.prepare(snapshot,{aspect:width/height,signal});check();
   renderer.draw(snapshot,width,height,{exportFrame:true});renderer.draw(snapshot,width,height,{exportFrame:true});check();const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));check();if(!blob)throw Error('The browser could not encode the image.');const bytes=new Uint8Array(await blob.arrayBuffer());check();
   const meta=M.sceneRecord(snapshot,{application:'The Sphere Observatory '+(window.SphereBuild?.version||'1.8.0'),build:window.SphereBuild||{status:'unverified local build'},location:identity,title,units:'km, seconds, degrees',image:{width,height,render:renderer.renderInfo,projection:snapshot.projection,horizontalFieldOfView:snapshot.projection==='panorama'?360:snapshot.fov},readiness:'complete-frame preparation; cold repeatability remains under verification',assumptions});
   const enc=new TextEncoder();download(SphereZip([['photograph.png',bytes],['scene.json',enc.encode(JSON.stringify(meta,null,2))],['READ-ME.txt',enc.encode('The Sphere Observatory\nImport scene.json to restore this photograph. Geometry and lighting are approximations; see scene metadata.\n')]]),'sphere-photograph-'+new Date().toISOString().replace(/[:.]/g,'-')+'.zip');captureStatus('complete','Photograph and scene exported.');
  }catch(e){const cancelled=signal.aborted||e.name==='AbortError',message=cancelled?'Capture cancelled.':e.message;captureStatus(cancelled?'cancelled':'failed',message);toast(message);}finally{captureController=null;capturing=false;button.disabled=false;dirty=true;last=performance.now();}
 }
 $('capture').onclick=capture;
 function hud(){const fpsNow=performance.now();if(fpsNow-fpsStart>=1000){measuredFps=frameCount*1000/(fpsNow-fpsStart);frameCount=0;fpsStart=fpsNow;}const starAngle=2*M.degrees(Math.asin(M.clamp(state.starRadius/M.length(state.position),0,1))),target=window.SphereSites?SphereSites.trace(state.position,state.forward,state,M.trace):M.trace(state.position,state.forward,state);const attached=SphereInspection.plate(state),ground=SphereInspection.surface(state);$('altitudeReadout').textContent=distance(attached?ground.altitude:SphereLanding.heightAboveGround(state));$('altitudeReadout').previousElementSibling.textContent=attached?'ALTITUDE · SHADE '+attached.id:'ALTITUDE';$('altitudeReadout').title=attached?'Distance above the inspected Shade; '+distance(state.radius-M.length(state.position))+' above the shell':'';$('starReadout').textContent=starAngle.toFixed(4)+'°';$('sunReadout').textContent=Math.round(M.sunVisibility(state.position,state,256)*100)+'%';$('speedReadout').textContent=state.walkMode?(keys.has('ShiftLeft')||keys.has('ShiftRight')?'6 m/s · run':'2.8 m/s · walk'):distance(state.autoSpeed===false?state.speed:(SphereTravel.estimate(state,state.forward)))+'/s'+(state.autoSpeed===false?'':' · auto');$('targetName').textContent=target.kind;$('targetDistance').textContent=distance(target.distance);$('timeReadout').textContent=timeLabel(state.time);window.dispatchEvent(new Event('sphere-telemetry'));if(document.activeElement!==$('timeSlider'))$('timeSlider').value=M.clamp(state.time,state.collection?-259200:-36000,state.collection?259200:36000);$('performance').textContent=canvas.width+' × '+canvas.height+' · '+(state.playing||keys.size?'LIVE':'IDLE')+(state.playing||keys.size?' '+Math.round(measuredFps)+' fps':'')+' · CPU '+(renderer.cpuMs||0).toFixed(1)+' ms'+(renderer.gpuMs!==null?' · GPU '+renderer.gpuMs.toFixed(1)+' ms':'')+(previewQuality.scale<1&&(state.playing||keys.size)?' · adaptive '+Math.round(previewQuality.scale*100)+'%':'');$('performance').title=renderer.device;}
 function previewViewport(rect,now,live){
  const fieldSize=window.SphereFieldCamera?.size(rect);
  if(fieldSize)return fieldSize;
  if(renderer.spatialUpscaling==='quality'||renderer.spatialUpscaling==='native-display'){const scale=Math.min(devicePixelRatio||1,Math.sqrt(3840*2160/Math.max(1,rect.width*rect.height)));return {width:Math.max(1,Math.round(rect.width*scale)),height:Math.max(1,Math.round(rect.height*scale)),adaptiveScale:1};}
  const requested=Math.min(devicePixelRatio||1,1.5)*state.quality;
  const adaptiveScale=$('adaptivePreview')?.checked!==false && live ? previewQuality.update(renderer.gpuMs,1000/previewFps,now,renderer.lastGpuFrame) : 1;
  const scale=Math.min(requested*adaptiveScale,Math.sqrt(3840*2160/Math.max(1,rect.width*rect.height)));
  return {width:Math.max(1,Math.floor(rect.width*scale)),height:Math.max(1,Math.floor(rect.height*scale)),adaptiveScale};
 }
 function frame(now){requestAnimationFrame(frame);const elapsed=(now-last)/1000,dt=Math.min(.05,elapsed);last=now;if(document.hidden||capturing||travelHold)return;
  if(window.spherePreviewSuspended){window.SphereStageFrame?.regionalFrame?.(now,false,state);return;}
  const mainOwnsGround=!window.sphereStageCovered && !window.SphereStageFrame?.surfaceGroundHeld;
  const oldPosition=state.position.slice();
  integratingMovement=true;
  SphereTiming.advance(state,elapsed,dt=>{if(state.playing)dirty=true;
  // The foreground pack owns motion and terrain requests. The shared clock
  // keeps ticking while Main's last grounded camera is parked behind it.
  if(!mainOwnsGround)return;
  if(window.SphereEnhancements?.measuring){}
  else if(SphereTravel.stepTakeoff(state,dt)){dirty=true;}
  else if(state.walkMode){keyboardLook(dt);if(SphereSites.step(state,keys,dt)){dirty=true;moved();}}
  else if(keys.size){const b=M.basis(state.forward,state.up),vertical=verticalFlight||SphereInspection.surface(state).up;let move=[0,0,0];for(const [key,vec] of [['KeyW',b.f],['KeyS',M.mul(b.f,-1)],['KeyD',b.r],['KeyA',M.mul(b.r,-1)],['KeyE',vertical],['KeyQ',M.mul(vertical,-1)]])if(keys.has(key))move=M.add(move,vec);
   keyboardLook(dt);
   if(M.length(move)>0){const dir=M.norm(move);const base=1000*SphereTravel.speed(state,dir,dt,keys.has('ShiftLeft')||keys.has('ShiftRight'));let step=(window.SphereStageFrame?.movementSpeed?.(base,dt,state.walkMode?null:{boost:keys.has('ShiftLeft')||keys.has('ShiftRight')})??base)*dt*.001;if(state.layoutVersion!==2){const star=M.sphereDistance(state.position,dir,[0,0,0],state.starRadius*1.02);if(star<step)step=Math.max(0,star-1);}const travel=window.SphereLanding?SphereLanding.move(state,dir,step):window.SphereFlight?SphereFlight.move(state,dir,step):{position:M.add(state.position,M.mul(dir,step))};let p=travel.position;const r=M.length(p);const limit=state.layoutVersion===2?state.radius*1.999:state.radius-1;if(r>=limit)p=M.mul(M.norm(p),limit);if(state.layoutVersion!==2&&r<=state.starRadius*1.02)p=M.mul(M.norm(p),state.starRadius*1.02);const crossed=state.radius-M.length(state.position)>1000&&state.radius-r<=1000;state.position=p;if(crossed&&state.autoSpeed===false)autoLevelIfNearSurface();moved();if(travel.landed){sync();$('viewTitle').textContent='Arriving on foot';toast('Landing here. Drag to look; W A S D to walk, Shift to run, Space to jump.');}dirty=true;}
  }
  if(!localLocked()&&!window.SphereEnhancements?.measuring&&(state.autoSpeed===false?SphereInspection.level(state):SphereTravel.level(state,dt)))dirty=true;
  });
 integratingMovement=false;
 const translated=poseChanged&&Math.hypot(...oldPosition.map((v,i)=>v-state.position[i]))>1e-7;
 if(poseChanged){poseChanged=false;moved();}
 if(mainOwnsGround){
  if(translated)window.SphereStageFrame?.manualMovement?.(state,oldPosition);
  else window.SphereStageFrame?.settleApproach?.(state);
 }
  if(window.SphereStageFrame?.regionalFrame?.(now,false,state)){
    if(mainOwnsGround&&now-hudTime>250){hudTime=now;hud();}
    return;
  }
  if(mainOwnsGround&&(dirty||renderer.needsFrame)&&window.SphereLoading?.needs(state)){SphereLoading.ensureCurrent();return;}
  if((dirty||renderer.needsFrame)&&mainOwnsGround&&(now-lastPreviewDraw>=1000/previewFps-.8)){
   const {width,height,adaptiveScale}=previewViewport(viewport.getBoundingClientRect(),now,state.playing||keys.size||drag);
   const start=performance.now();renderer.draw(state,width,height,{adaptiveScale});
   window.SphereFieldCamera?.submit(canvas);
   window.SphereCameraLocator?.present(viewport,state);
   if(W.active(state))displayedWind={meadow:state.meadow,phase:W.phase(state)};
   frameCount++;lastPreviewDraw=SphereTiming.previewStamp(lastPreviewDraw,now,previewFps);renderCost=performance.now()-start;dirty=false;
  }
  if(mainOwnsGround && now-hudTime>250){hudTime=now;hud();}
 }
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();$('error').hidden=false;$('error').textContent='The graphics context was interrupted. Reload this page to restore the renderer. Exported scenes and saved viewpoints are safe.';capturing=true;clearFlightKeys();});
 // Diagnostics used by local verification. No network or remote control interface.
 window.SphereApp={resumeAddress,refreshAddress:()=>{if($('exactPosition')?.open)syncCameraFields();},chooseFlightSpeed,get manualFlightMps(){return state.autoSpeed===false?state.speed*1000:null;},previewViewport,clearNavigation:clearFlightKeys,setLocalInspection:owner=>{if(owner!==null&&(!window.SphereBiomeMainLocalSupportV6?.isOwner(owner)||!owner.usesRenderer(renderer)))throw Error('Actual Main local inspection owner required');localInspection=owner;clearFlightKeys();},get travelHeld(){return travelHold;},setTravelHold:v=>{travelHold=v;clearFlightKeys();dirty=true;last=performance.now();},commitTravel:(next,candidate)=>{if(localInspection&&(!localInspection.ready(next)||next.playing!==false))throw Error('The exact prepared paused native scene is required at commit');const clean=localInspection?structuredClone(next):M.validate(next);if(!localInspection)W.playback(clean,state.playing);displayedWind=null;SphereLanding.activate(candidate,clean);SphereTravel.reset();verticalFlight=null;state=preferredSpeed(clean);resumeAddress();sync();},get busy(){return capturing;},get sceneSeconds(){return state.time;},get playing(){return state.playing;},getState:()=>structuredClone(state),snapshot,get displayedWindPhase(){return displayedPhase();},takeoff,setPlaying,setState:s=>{if(localLocked()){localNotice();sync();return;}const next=M.validate(s);if(W.active(next)&&s.time!==state.time&&s.meadow?.windAnchorSceneTime===state.meadow?.windAnchorSceneTime)W.scrub(next);W.playback(next,state.playing);displayedWind=null;
  const samePose=['position','forward','up'].every(k=>Array.isArray(s[k])&&s[k].every((v,i)=>v===state[k][i]));
  if(next.shadeAttachment!==null&&next.shadeAttachment===state.shadeAttachment&&samePose)SphereInspection.transport(state,next);
  if(!samePose){SphereTravel.reset();verticalFlight=null;}state=preferredSpeed(next);SphereInspection.level(state);sync();},preset,buildPreset,autoLevelIfNearSurface,renderer,draw:requestDraw,get viewRevision(){return viewRevision;},refreshTelemetry:()=>{hudTime=0;},setBusy:(v,{keepKeys=false}={})=>{capturing=v;if(!keepKeys)clearFlightKeys();dirty=true;last=performance.now();},capture,cancelCapture:()=>captureController?.abort(),record,assumptions,toast,download,get renderCost(){return renderCost;}};
 // The optional pilot recorder needs a camera sample without cloning the entire world on each frame.
 window.SphereApp.cameraSample=()=>({position:[...state.position],forward:[...state.forward],up:[...state.up],
  fov:state.fov,time:state.time,mode:state.walkMode?'walk':'flight',playing:state.playing,
  walkPosition:state.walkPosition?.slice()??null,walkSurface:state.walkSurface,siteId:state.siteId,
  siteAnchor:state.siteAnchor,terrainAnchor:state.terrainAnchor});
 sync();showBookmarks();if(innerWidth<760)document.body.classList.add('panel-hidden');
 // The loading screen paints the first prepared frame. An earlier preview
 // races it and can compile the weather synchronously while controls are live.
 if(window.SpherePreparedProgram && !window.SphereLoading?.ready){
   window.addEventListener('sphere-view-ready',()=>{last=performance.now();requestAnimationFrame(frame);},{once:true});
 }else requestAnimationFrame(frame);
})();
