import {build} from 'esbuild';
import * as three from 'three';
import path from 'node:path';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

// Compile only the circuit and bay from the operator's local source tree.
// Inject the host Three namespace. Loading a second copy breaks renderer
// resource ownership, shader chunks and instanceof checks on disposal.
export async function bundleApex(root){
  const examples=fileURLToPath(new URL('../../node_modules/three/examples/jsm/',import.meta.url));
  const output=await build({
    stdin:{resolveDir:root,contents:[
      "export {DriveGame,writeFrame,FRAME_FIELDS} from './packages/experience/src/drive.ts';",
      "export {Controls} from './packages/experience/src/input.ts';",
      "export {activateCircuit} from './packages/vehicle-dynamics/src/index.ts';",
      "export {RaceWorld,HOUSE_LIVERY,RaceAudio} from './packages/race-world/src/index.ts';",
      "export {loadCircuit,fetchCircuitFile} from './packages/circuits/src/index.ts';"
    ].join('\n')},
    format:'iife',globalName:'runtime',write:false,bundle:true,target:'es2022',minify:true,
    plugins:[{name:'realm-three',setup(b){
      // r187 renamed the HDR loader and folded soft shadows into PCF.
      b.onLoad({filter:/[\\/]race-world[\\/]src[\\/](world|light)\.ts$/},async args=>({
        loader:'ts',contents:(await readFile(args.path,'utf8'))
          .replaceAll('RGBELoader','HDRLoader').replaceAll('PCFSoftShadowMap','PCFShadowMap')
      }));
      b.onResolve({filter:/^three$/},()=>({path:'three',namespace:'realm'}));
      b.onLoad({filter:/.*/,namespace:'realm'},()=>({
        contents:'export const {'+Object.keys(three).join(',')+'}=hostThree;'
      }));
      b.onResolve({filter:/^three\/(addons|examples\/jsm)\//},({path:name})=>({
        path:path.join(examples,name.replace(/^three\/(addons|examples\/jsm)\//,''))
      }));
    }}]
  });
  return 'export function bind(hostThree){\n'+output.outputFiles[0].text+'\nreturn runtime;\n}';
}
