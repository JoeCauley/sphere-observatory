// Render non-overlapping sightline intervals back-to-front. Opaque depth stops
// each interval at its sample. Solid objects closer than the parcel see no haze.
const corners='vec2[3](vec2(-1.,-1.),vec2(3.,-1.),vec2(-1.,3.))';
const slices=16;
const vertex=`#version 300 es
precision highp float;
uniform vec4 bounds;out vec2 ndc;flat out float slice;
void main(){
 vec2 q=${corners}[gl_VertexID];ndc=mix(bounds.xy,bounds.zw,.5+.5*q);
 gl_Position=vec4(ndc,0.,1.);slice=float(${slices-1}-gl_InstanceID);
}`;
const fragment=`#version 300 es
precision highp float;
in vec2 ndc;flat in float slice;out vec4 frag;
uniform vec3 right,up,forward,relative,radii,tint;uniform vec2 focal,depthRange;
uniform float coefficient;uniform bool perspective;
void main(){
 vec3 ray=normalize(forward+ndc.x/focal.x*right+ndc.y/focal.y*up);
 vec3 d=ray/radii,o=-relative/radii;
 float a=dot(d,d),v=dot(o,d)/a,h=1.-dot(o-v*d,o-v*d);
 if(h<=0.)discard;
 float span=sqrt(h/a),first=max(0.,-v-span),last=span-v;if(last<=first)discard;
 float t0=mix(first,last,slice/${slices}.),t1=mix(first,last,(slice+1.)/${slices}.);
 float t=(t0+t1)*.5,core=max(0.,h-a*(t+v)*(t+v));
 float alpha=1.-exp(-coefficient*core*core*(t1-t0));if(alpha<.00012)discard;
 gl_FragDepth=perspective?clamp(.5*(1.+depthRange.x)-.5*depthRange.y/max(.001,t*dot(ray,forward)),0.,1.):
 log2(1.+max(0.,t)*depthRange.x)/depthRange.y;
 frag=vec4(tint*alpha,alpha);
}`;
const programs=new WeakMap(),bad=new WeakSet();
function program(gl){
 if(programs.has(gl))return programs.get(gl);
 const p=gl.createProgram();
 for(const [type,text] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
   const s=gl.createShader(type);gl.shaderSource(s,text);gl.compileShader(s);gl.attachShader(p,s);gl.deleteShader(s);
 }
 gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS)){
   const message=gl.getProgramInfoLog(p);gl.deleteProgram(p);throw Error('Air volume shader '+message);
 }
 const u=Object.fromEntries(['right','up','forward','relative','radii','tint','focal','depthRange','coefficient','bounds','perspective'].map(n=>[n,gl.getUniformLocation(p,n)]));
 const out={p,u};programs.set(gl,out);return out;
}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export function drawAir(gl,field,camera){
 if(!field?.blobs.length || bad.has(gl) || gl.isContextLost())return 0;
 const {eye,right,up,forward,focal,depth,perspective}=camera;
 const visible=[];
 for(const blob of field.blobs){
   const delta=blob.center.map((x,i)=>x-eye[i]),dist=dot(delta,forward),span=Math.max(...blob.radius);
   if(dist+span<=.05 || Math.hypot(...delta)>2000 || blob.k<.00001)continue;
   let bounds=[-1,-1,1,1];
   if(dist>span*1.05){
     const corners=[];for(const x of [-span,span])for(const y of [-span,span])for(const z of [-span,span])
       corners.push([(dot(delta,right)+x)*focal[0]/(dist+z),(dot(delta,up)+y)*focal[1]/(dist+z)]);
     const xs=corners.map(c=>c[0]),ys=corners.map(c=>c[1]);
     bounds=[Math.max(-1,Math.min(...xs)),Math.max(-1,Math.min(...ys)),Math.min(1,Math.max(...xs)),Math.min(1,Math.max(...ys))];
     if(bounds[0]>=bounds[2]||bounds[1]>=bounds[3])continue;
   }
   visible.push({blob,delta,dist,bounds});
 }
 if(!visible.length)return 0;
 let pipe;try{pipe=program(gl);}catch(e){bad.add(gl);throw e;}
 const {p,u}=pipe;gl.useProgram(p);gl.bindVertexArray(null);
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(false);gl.enable(gl.BLEND);
 gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 gl.uniform3fv(u.right,right);gl.uniform3fv(u.up,up);gl.uniform3fv(u.forward,forward);
 gl.uniform2fv(u.focal,focal);gl.uniform2fv(u.depthRange,depth);gl.uniform1i(u.perspective,!!perspective);
 gl.uniform3fv(u.tint,field.tint);
 for(const {blob,delta,bounds} of visible.sort((a,b)=>b.dist-a.dist)){
   gl.uniform4fv(u.bounds,bounds);gl.uniform3fv(u.relative,delta);gl.uniform3fv(u.radii,blob.radius);
   gl.uniform1f(u.coefficient,blob.k);gl.drawArraysInstanced(gl.TRIANGLES,0,3,slices);
 }
 gl.disable(gl.BLEND);gl.depthMask(true);
 return visible.length;
}
export function retireAir(gl){
 const pipe=programs.get(gl);if(pipe)gl.deleteProgram(pipe.p);programs.delete(gl);bad.delete(gl);
}
