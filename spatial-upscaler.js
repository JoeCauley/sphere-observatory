// FidelityFX Super Resolution 1, EASU followed by RCAS. The final resolve feeds the two passes.
(function(root){
'use strict';
const vertex='#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}';
class SpatialUpscaler{
 constructor(gl,{alpha=false}={}){
  this.gl=gl;this.programs=[];this.targets=[];
  try{
   for(const [i,source] of [root.SphereFsrShaders.easu,root.SphereFsrShaders.rcas].entries()){
    // A pack's transparent pixels carry the live cavity. Preserve their coverage
    // through both passes using the same pixel-centre transform as EASU.
    const fragment=alpha?(i===0?source.replace('fsrColor = vec4(pix, 1.0);',
      'float a=texture(textureSampler,(gl_FragCoord.xy*con0.xy)/vec2(textureSize(textureSampler,0))).a; fsrColor=vec4(min(pix,vec3(a)),a);'):
      source.replace('fsrColor = vec4(pixR, pixG, pixB, 1.0);',
      'float a=texelFetch(textureSampler,ivec2(gl_FragCoord.xy),0).a;fsrColor=vec4(clamp(vec3(pixR,pixG,pixB),vec3(0.),vec3(a)),a);')):source;
    const program=gl.createProgram();this.programs.push(program);
    for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
     const shader=gl.createShader(type);try{
       gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));gl.attachShader(program,shader);
     }finally{gl.deleteShader(shader);}
    }
    gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);gl.uniform1i(gl.getUniformLocation(program,'textureSampler'),0);
   }
   for(let i=0;i<2;i++)this.targets.push({texture:gl.createTexture(),fbo:gl.createFramebuffer()});
  }catch(e){this.dispose();throw e;}
 }
 prepare(iw,ih,ow,oh){
  const size=[iw,ih,ow,oh].join('/');if(size===this.size)return;
  const gl=this.gl,[easu,rcas]=this.programs;gl.activeTexture(gl.TEXTURE0);
  for(const [i,[w,h]] of [[iw,ih],[ow,oh]].entries()){
   const {texture,fbo}=this.targets[i];gl.bindTexture(gl.TEXTURE_2D,texture);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
   for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.NEAREST);
   for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
   gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete spatial upscaler target');
  }
  gl.useProgram(easu);
  for(const [idx,values] of [[iw/ow,ih/oh,.5*iw/ow-.5,.5*ih/oh-.5],[1/iw,1/ih,1/iw,-1/ih],[-1/iw,2/ih,1/iw,2/ih],[0,4/ih,0,0]].entries())gl.uniform4f(gl.getUniformLocation(easu,'con'+idx),...values);
  gl.useProgram(rcas);gl.uniform4f(gl.getUniformLocation(rcas,'con'),.5,0,0,0);
  this.size=size;this.bytes=(iw*ih+ow*oh)*4;
 }
 present(w,h){
  const gl=this.gl;gl.bindVertexArray(null);gl.activeTexture(gl.TEXTURE0);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.viewport(0,0,w,h);
  for(const [i,label] of ['EASU','RCAS'].entries()){
   gl.bindFramebuffer(gl.FRAMEBUFFER,i===0?this.targets[1].fbo:null);gl.useProgram(this.programs[i]);gl.bindTexture(gl.TEXTURE_2D,this.targets[i].texture);gl.drawArrays(gl.TRIANGLES,0,3);
  }
  gl.bindTexture(gl.TEXTURE_2D,null);
 }
 dispose(){
  for(const t of this.targets){this.gl.deleteTexture(t.texture);this.gl.deleteFramebuffer(t.fbo);}
  for(const p of this.programs)this.gl.deleteProgram(p);
  this.targets=[];this.programs=[];this.bytes=0;
 }
}
root.SphereSpatialUpscaler=SpatialUpscaler;
})(window);