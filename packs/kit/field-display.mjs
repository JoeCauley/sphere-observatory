// The pack owns its draw buffer and depth. The host supplies the selected display
// mode and the same EASU / RCAS programs used by the cavity and native habitats.
export class FieldDisplay{
 constructor(gl,host){this.gl=gl;this.host=host;this.pass=null;this.depth=null;this.depthSize='';}
 begin(width,height){
   this.output=[width,height];
   const quality=this.host?.SphereApp?.renderer?.spatialUpscaling==='quality';
   this.internal=quality?[Math.max(1,Math.round(width/1.5)),Math.max(1,Math.round(height/1.5))]:[width,height];
   this.quality=quality;
   if(!quality){if(this.pass)this.dispose();return this.internal;}
   const gl=this.gl,[iw,ih]=this.internal;
   this.pass??=new this.host.SphereSpatialUpscaler(gl,{alpha:true});
   if(this.depth && this.depthSize!==iw+'/'+ih){
     gl.bindFramebuffer(gl.FRAMEBUFFER,this.pass.targets[0].fbo);
     gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_STENCIL_ATTACHMENT,gl.RENDERBUFFER,null);
   }
   this.pass.prepare(iw,ih,width,height);
   gl.bindFramebuffer(gl.FRAMEBUFFER,this.pass.targets[0].fbo);
   const id=iw+'/'+ih;
   if(this.depthSize!==id){
     this.depth??=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,this.depth);
     gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH24_STENCIL8,iw,ih);
     gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_STENCIL_ATTACHMENT,gl.RENDERBUFFER,this.depth);
     if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Field display depth target is incomplete.');
     this.depthSize=id;
   }
   gl.viewport(0,0,iw,ih);return this.internal;
 }
 get framebuffer(){return this.quality?this.pass.targets[0].fbo:null;}
 finish(){if(this.quality)this.pass.present(...this.output);}
 inspect(){return {internal:this.internal,output:this.output,mode:this.quality?'FSR 1 Quality':'native',bytes:(this.pass?.bytes??0)+(this.depth?4*this.internal[0]*this.internal[1]:0)};}
 dispose(){this.pass?.dispose();this.pass=null;if(this.depth)this.gl.deleteRenderbuffer(this.depth);this.depth=null;this.depthSize='';}
}
