import {Matrix4,Quaternion,Vector3,Euler} from 'three';
const rad=d=>d*Math.PI/180;
/** Bicycle space to place space. Leaning pivots on the tyre contact line; heading is counter-clockwise from +x. */
export function placement({position,heading=0,lean=0}){
  return new Matrix4().compose(new Vector3(...position),new Quaternion().setFromEuler(new Euler(rad(lean),rad(heading),0,'YXZ')),new Vector3(1,1,1));
}
