// In the station chart x follows the wall, z crosses it and y rises into the cavity.
export const opticsGLSL=`
uniform vec3 opticEye;
uniform vec4 opticFan[2],opticShape;
uniform bool opticsOn;
bool fanPlane(inout vec2 interval,float q,float v){
  if(abs(v)<1.e-8)return q>=0.;
  float t=-q/v;
  if(v>0.)interval.x=max(interval.x,t);else interval.y=min(interval.y,t);
  return interval.y>interval.x;
}
float pathWeight(vec4 head,vec3 direction,float stop,inout float first){
  float u=-1.-opticEye.z,du=-direction.z,l=opticEye.x-head.x-u*head.z;
  float dl=direction.x-du*head.z,v=opticEye.y-head.y-u*head.w,dv=direction.y-du*head.w;
  if(dv<-.0001)return 0.;
  float w=opticShape.x+u*opticShape.z,dw=du*opticShape.z;
  vec2 t=vec2(0.,stop);
  if(!fanPlane(t,u+36.,du)||!fanPlane(t,opticShape.y-u,-du)
     ||!fanPlane(t,w-l,dw-dl)||!fanPlane(t,w+l,dw+dl)
     ||!fanPlane(t,v+opticShape.w*.5,dv)||!fanPlane(t,opticShape.w*.5-v,-dv))return 0.;
  float mid=(t.x+t.y)*.5,edge=max(0.,w+mid*dw-abs(l+mid*dl));
  first=min(first,t.x);
  vec3 depth=2.*(vec3(v)+dv*vec3(t.x,mid,t.y))/opticShape.w;
  float density=dot(max(vec3(0.),1.-depth*depth),vec3(1.,4.,1.))/6.;
  return 1.-exp(-(t.y-t.x)*density*min(1.,edge/max(3.,opticShape.x*.45))*2.4);
}
float projectedField(vec3 direction,float stop,out float first){
  first=stop;if(!opticsOn)return 0.;
  float a=pathWeight(opticFan[0],direction,stop,first);
  float b=pathWeight(opticFan[1],direction,stop,first);
  return 1.-(1.-a)*(1.-b);
}
vec3 projectedSky(vec3 ray,float day){
  float elevation=clamp(ray.y,0.,1.);
  return mix(vec3(.024,.043,.075),mix(vec3(.67,.82,.95),vec3(.16,.44,.83),sqrt(elevation)),day);
}`;
export function opticalProgram(shared,mainDepth,packFar){
  return `#version 300 es
  precision highp float;
  in vec2 uv;out vec4 frag;
  uniform vec2 lens,depthScale;uniform vec3 forward,right,up;
  uniform bool perspectiveDepth,linearColor;uniform float direct;
  ${opticsGLSL}
  void main(){
   vec3 ray=normalize(forward+right*uv.x/lens.x+up*uv.y/lens.y);
   float first;float weight=projectedField(ray,5.e5,first);if(weight<.0001)discard;
   float d=max(.02,first),z=max(.02,d*dot(forward,ray));
   gl_FragDepth=perspectiveDepth?clamp(.5*(1.+depthScale.x)-.5*depthScale.y/z,0.,1.):
     ${mainDepth?'log2(1.+d*.001)/depthScale.x':packFar?'log2(1.+d)/'+Math.log2(1+packFar).toPrecision(15):'log2(1.+d)/log2(2000001.)'};
   vec3 c=projectedSky(ray,direct);
   if(linearColor)c=pow(c,vec3(2.2));
   frag=vec4(c*weight,weight);
  }`;
}
export function opticalUniforms(gl,loc,place,eye,enabled){
  gl.uniform1i(loc.opticsOn,enabled);
  if(!enabled)return;
  gl.uniform3f(loc.opticEye,eye[0]-place.x,eye[1]-place.y,eye[2]-place.z);
  gl.uniform4fv(loc['opticFan[0]'],place.heads.flatMap(h=>[h.x,h.y,h.skew,h.slope]));
  const h=place.heads[0];gl.uniform4f(loc.opticShape,h.aperture,h.reach,h.spread,h.thickness);
}
