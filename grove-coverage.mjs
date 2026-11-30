// Orthographic coverage of the same triangles that the native stand draws.
export const width=128;
export function rasterStand(state,stand,host=globalThis){
  if(!stand)return null;
  const M=host.SphereMath,c=stand.chart;
  const basis=[c.east,M.mul(c.origin,-1),c.north],origin=M.mul(c.origin,state.radius);
  const frame={basis,local:q=>basis.map(axis=>M.dot(M.sub(q,origin),axis))};
  const roots=[stand.buttress,...stand.trees,stand.fallen].map(t=>t.local);
  const x=roots.map(t=>t.eastM),z=roots.map(t=>t.northM);
  const left=Math.min(...x)-80,right=Math.max(...x)+80,bottom=Math.min(...z)-80,top=Math.max(...z)+80;
  const center=[(left+right)/2,(bottom+top)/2],spanM=Math.max(right-left,top-bottom);
  const side=width*2,scale=side/spanM,height=new Float32Array(side*side).fill(-Infinity);
  const surface=new Uint8Array(side*side*4);
  const vertex=p=>[(p[0]*1000-center[0])*scale+side/2,p[1],(p[2]*1000-center[1])*scale+side/2];
  let triangles=0;
  function tri(p,q,r,color){
    const a=vertex(p),b=vertex(q),c=vertex(r),bx=b[0]-a[0],bz=b[2]-a[2],cx=c[0]-a[0],cz=c[2]-a[2];
    const area=bx*cz-bz*cx;if(Math.abs(area)<1e-8)return;
    const i0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),i1=Math.min(side-1,Math.ceil(Math.max(a[0],b[0],c[0])));
    const j0=Math.max(0,Math.floor(Math.min(a[2],b[2],c[2]))),j1=Math.min(side-1,Math.ceil(Math.max(a[2],b[2],c[2])));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const px=i+.5-a[0],pz=j+.5-a[2],u=(px*cz-pz*cx)/area,v=(bx*pz-bz*px)/area;
      if(u<0||v<0||u+v>1)continue;
      const h=a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]),index=j*side+i;
      if(h<height[index])continue;height[index]=h;
      for(let k=0;k<3;k++)surface[index*4+k]=Math.round(255*Math.max(0,Math.min(1,color[k])));
      surface[index*4+3]=255;
    }
    triangles++;
  }
  const mesh={data:[],triangles:[],tri,quad(a,b,c,d,color){tri(a,b,c,color);tri(a,c,d,color);}};
  host.SphereJungleStand.emit(mesh,frame,state,stand,[-Infinity,-Infinity,Infinity,Infinity],false,()=>0,[]);
  const rgba=new Uint8Array(width*width*4);
  for(let j=0;j<width;j++)for(let i=0;i<width;i++)for(let k=0;k<4;k++){
    const at=(2*j*side+2*i)*4+k;
    rgba[(j*width+i)*4+k]=Math.round((surface[at]+surface[at+4]+surface[at+side*4]+surface[at+side*4+4])*.25);
  }
  return {center,spanM,rgba,triangles};
}
