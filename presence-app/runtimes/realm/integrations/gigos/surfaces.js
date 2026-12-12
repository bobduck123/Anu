import * as T from 'three';

// Tileable fine-grain leather.
// The height field is periodic so a tiled sample retains continuous lighting at its edges.
function normalTile(height,n,scale,repeat){
  const pixels=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const read=(xx,yy)=>height[((yy+n)%n)*n+(xx+n)%n];
    const dx=(read(x-1,y)-read(x+1,y))*scale,dy=(read(x,y-1)-read(x,y+1))*scale;
    const len=Math.hypot(dx,dy,1),i=(y*n+x)*4;
    pixels[i]=128+127*dx/len;pixels[i+1]=128+127*dy/len;pixels[i+2]=128+127/len;pixels[i+3]=255;
  }
  const texture=new T.DataTexture(pixels,n,n,T.RGBAFormat);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.repeat.set(repeat,repeat);
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;texture.anisotropy=4;texture.needsUpdate=true;return texture;
}
export function leatherGrain(){
  const n=128, cells=21, heights=new Float32Array(n*n), centres=[];
  let seed=13822;const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<cells*cells;i++)centres.push([.18+random()*.64,.18+random()*.64]);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const px=x*cells/n,py=y*cells/n,ix=Math.floor(px),iy=Math.floor(py);let d0=9,d1=9;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      const [cx,cy]=centres[((iy+j+cells)%cells)*cells+(ix+i+cells)%cells];
      const d=(ix+i+cx-px)**2+(iy+j+cy-py)**2;
      if(d<d0){d1=d0;d0=d;}else if(d<d1)d1=d;
    }
    heights[y*n+x]=Math.min(1,(d1-d0)*6)*.46+random()*.09;
  }
  return normalTile(heights,n,.54,5);
}
