/** Trusted build-time catalogue. Data received from a room never supplies a file URL. */
export const relief=Object.freeze({
  key:'synthetic-relief',world:'doltone',anchorId:'wed-011',anchorKind:'cabinet',
  title:'Synthetic brass relief',classification:'synthetic technical fixture',
  creator:'Presence',source:'integrations/capture/generate-fixture.mjs',
  permission:'Original project-generated mathematical fixture; no venue or third-party capture',
  url:'/assets/synthetic-relief.ply.bin',format:'ply',units:'m',up:'Y',
  count:3542,byteLength:198780,sha256:'22ab7965131eb38d2c2f12711cbf1687bc7c1b0ae08ee48c1dd624852eaba839',
  width:1.26,height:.74,
  referenceProxySize:Object.freeze([1.6,1.05,.7])
});

export function captureAnchor(key,world) {
  if(key!==relief.key || world?.id!==relief.world || world.units!=='m')return null;
  const anchor=world.entities.find(e=>e.id===relief.anchorId);
  if(anchor?.kind!==relief.anchorKind || !anchor.solid)return null;
  if(!Array.isArray(anchor.size)||anchor.size.length!==3 || !anchor.size.every(n=>Number.isFinite(n)&&n>0) ||
    !Array.isArray(anchor.position)||anchor.position.length!==3||!anchor.position.every(Number.isFinite) ||
    !Number.isFinite(anchor.rotation))return null;
  const [w,h,d]=anchor.size, [x,y,z]=anchor.position, yaw=anchor.rotation;
  const scale=Math.min(w/relief.referenceProxySize[0],h/relief.referenceProxySize[1]);
  const offset=-d/2-.004*scale;
  return {position:[x+Math.sin(yaw)*offset,y+h/2,z+Math.cos(yaw)*offset],yaw,scale};
}

export async function verifyCapture(bytes){
  if(bytes.byteLength!==relief.byteLength)throw Error('Unexpected capture size.');
  const result=await crypto.subtle.digest('SHA-256',bytes);
  const hash=Array.from(new Uint8Array(result),v=>v.toString(16).padStart(2,'0')).join('');
  if(hash!==relief.sha256)throw Error('Capture integrity check failed.');
}
