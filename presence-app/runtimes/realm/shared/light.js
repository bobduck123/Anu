// Angles use degrees, reach uses metres, colour temperature uses kelvin.
export const lightDefaults = Object.freeze({
  type:'point', output:1, emissivity:1, kelvin:3200, spread:55,
  diffusion:.5, distance:9, decay:2, haze:0
});
export const lightRanges = Object.freeze({
  output:[0,4], emissivity:[0,3], kelvin:[1800,10000], spread:[5,160],
  diffusion:[0,1], distance:[.25,35], decay:[1,2], haze:[0,1]
});
export const lightTypes=['point','spot','area','directional'];
export function validLight(value) {
  if (!value || typeof value!=='object' || Array.isArray(value)) return false;
  if(Object.keys(value).some(key=>!Object.hasOwn(lightDefaults,key))||!lightTypes.includes(value.type))return false;
  if(value.type!=='spot' && Object.hasOwn(value,'haze') && value.haze!==0)return false;
  return Object.entries(lightRanges).every(([key,[min,max]])=>{
    if(key==='haze'&&!Object.hasOwn(value,key))return true; // Existing persisted fixtures predate this optional field.
    return Number.isFinite(value[key]) && value[key]>=min && value[key]<=max;
  });
}
export function fixtureConfig(entity) {return {...lightDefaults,...entity.light};}
