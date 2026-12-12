import {el,field,select,number,button} from './ui.js';
import {fixtureConfig,lightTypes,lightRanges} from '../shared/light.js';
export function lightControls(entity,save){
  const details=el('details');details.append(el('summary','Adjust this fixture'));
  const config=fixtureConfig(entity), house=entity.asset?.startsWith('gigos:chandelier-');
  const type=select(lightTypes,config.type);
  if(!house)details.append(field('Light source',type));
  const inputs={};
  const labels={output:'Illumination',emissivity:'Visible brightness',kelvin:'Colour temperature (K)',spread:'Beam spread (degrees)',diffusion:'Diffusion',distance:'Reach (m)',decay:'Falloff'};
  for(const [key,label] of Object.entries(labels)){
    if(house&&key==='spread')continue;
    const n=number(config[key],key==='kelvin'?100:key==='spread'?1:.05);
    [n.min,n.max]=lightRanges[key];inputs[key]=n;details.append(field(label,n));
  }
  if(!house){
    const density=number(config.haze,.05);[density.min,density.max]=lightRanges.haze;
    const setting=field('Haze density',density);inputs.haze=density;
    const toggle=()=>{setting.hidden=type.value!=='spot';};
    type.addEventListener('change',toggle);toggle();details.append(setting);
  }
  details.append(button('Apply fixture',()=>{
    const light={...config,type:house?'point':type.value};
    for(const [key,input] of Object.entries(inputs))light[key]=input.valueAsNumber;
    if(light.type!=='spot')light.haze=0;
    save(light);
  }));
  return details;
}
