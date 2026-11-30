// Main's linear irradiance and display transform for separately drawn local geometry.
export const fieldExposure=`
uniform vec4 uFieldExposure;
vec3 fieldDisplay(vec3 albedo){
 vec3 x=max(vec3(0.),albedo*uFieldExposure.rgb)*exp2(uFieldExposure.a);
 return pow(clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.),vec3(1./2.2));
}
`;
