import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRealmServer} from '../server/server.mjs';
import {validLight,fixtureConfig} from '../shared/light.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=fileURLToPath(new URL('../',import.meta.url)),out=process.env.REALM_EVIDENCE;
if(out)mkdirSync(out,{recursive:true});
const base={editable:true,solid:false,material:'plaster',behavior:'none',active:false,rotation:0};
const world={schemaVersion:1,id:'workshop',realmId:'lab',title:'Fixture workshop',visibility:'public',ownerTenantId:1,units:'m',bounds:[-8,8,-8,8],
  spawn:{position:[0,1.7,5.4],target:[0,1.65,0]},environment:{preset:'night',intensity:.2,fixture:1,diffusion:.5},entities:[
    {...base,id:'floor',label:'Floor',kind:'floor',position:[0,-.12,0],size:[15,.12,15],material:'black'},
    {...base,id:'panel',label:'Foreground baffle',kind:'prop',position:[-.51,.62,1.75],size:[.27,1.2,.12],material:'black'}]};
const legacy={type:'spot',output:1.8,emissivity:.1,kelvin:4200,spread:58,diffusion:.45,distance:3,decay:2};
assert.equal(validLight(legacy),true);assert.equal(fixtureConfig({light:legacy}).haze,0);
assert.equal(validLight({...legacy,haze:1.2}),false);assert.equal(validLight({...legacy,type:'area',haze:.5}),false);
assert.equal(validLight({...legacy,unknown:0}),false);
const fixture={...base,id:'test-spot',label:'Overhead light',kind:'light',position:[0,2.65,0],size:[.24,.3,.24],behavior:'switch',active:true,light:legacy};
const service=createRealmServer({worlds:[world],staticRoot:path.join(root,'dist'),editorInvite:'local-haze-test'}),origin=await service.listen();
let browser;
try{
  browser=await chromium.launch({args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
  const page=await browser.newPage({viewport:{width:840,height:620}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|webgl/i.test(m.text()))errors.push(m.text());});
  await page.goto(origin+'/?lot=workshop&capture=1&profile=performance#invite=local-haze-test');
  await page.waitForFunction(()=>window.realm?.connected&&realm.place?.firstFrame);
  const placement=await page.evaluate(f=>realm.commit([{type:'add',entity:f}],realm.revision,'Lamp placed.'),fixture);
  assert.equal(placement,true);
  async function controls(){
    await page.locator('#build').click();await page.getByLabel('Object',{exact:true}).selectOption(fixture.id);
    await page.getByText('Adjust this fixture',{exact:true}).click();
  }
  async function record(label){
    const image=await page.evaluate(key=>{
      const p=realm.place,r=p.renderer,gl=r.getContext();
      r.render(p.scene,p.camera);const buffer=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
      gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,buffer);
      window.hazePixels??={};window.hazePixels[key]=buffer;
      const objects=[];p.scene.traverse(o=>{if(o.name==='Spotlight haze')objects.push({shader:o.material.isShaderMaterial,depthWrite:o.material.depthWrite,depthTest:o.material.depthTest,castShadow:o.castShadow});});
      return {objects,png:r.domElement.toDataURL('image/png').split(',')[1]};
    },label);
    if(out)writeFileSync(path.join(out,label+'.png'),Buffer.from(image.png,'base64'));
    return image.objects;
  }
  await page.waitForFunction(()=>performance.now()-realm.place.lastDraw>600);
  assert.deepEqual(await record('haze-off'),[]);
  await controls();assert.equal(await page.getByLabel('Haze density').inputValue(),'0');
  await page.getByLabel('Haze density').fill('0.8');await page.getByRole('button',{name:'Apply fixture'}).click();
  await page.waitForFunction(()=>realm.world.entities.find(e=>e.id==='test-spot').light.haze===.8);
  await page.keyboard.press('Escape');
  assert.deepEqual(await record('haze-on'),[{shader:true,depthWrite:false,depthTest:true,castShadow:false}]);
  const pixels=await page.evaluate(()=>{
    const p=realm.place,gl=p.renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,off=hazePixels['haze-off'],on=hazePixels['haze-on'];
    let changed=0,peak=0;const diff=i=>Math.max(...[0,1,2].map(n=>Math.abs(off[i+n]-on[i+n])));
    for(let i=0;i<off.length;i+=4){const d=diff(i);if(d>=4)changed++;peak=Math.max(peak,d);}
    // A foreground opaque baffle sits in front of the cone. Sample its interior.
    const baffle=p.eye.clone().set(-.51,1.17,1.75).project(p.camera);
    const x=Math.floor((baffle.x+1)*w/2),y=Math.floor((baffle.y+1)*h/2);
    let baffleDifference=0;
    for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++)baffleDifference=Math.max(baffleDifference,diff(((y+dy)*w+x+dx)*4));
    return {width:w,height:h,changedPixels:changed,peakChannelDifference:peak,baffle7x7MaxDifference:baffleDifference};
  });
  assert.ok(pixels.changedPixels>500);assert.ok(pixels.peakChannelDifference>15);assert.equal(pixels.baffle7x7MaxDifference,0);
  const inside=await page.evaluate(()=>{
    const p=realm.place,r=p.renderer,gl=r.getContext(),volume=p.scene.getObjectByName('Spotlight haze');
    p.pose({position:[0,1.55,0],target:[1,1.55,0]});
    function centrePixel(visible){
      volume.visible=visible;r.render(p.scene,p.camera);const rgba=new Uint8Array(4);
      gl.readPixels(gl.drawingBufferWidth>>1,gl.drawingBufferHeight>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba);return Array.from(rgba);
    }
    return {off:centrePixel(false),on:centrePixel(true)};
  });
  assert.ok(inside.on[0]>inside.off[0]+10);
  await page.reload();await page.waitForFunction(()=>window.realm?.connected&&realm.place?.firstFrame);
  await controls();assert.equal(await page.getByLabel('Haze density').inputValue(),'0.8');
  await page.getByLabel('Light source').selectOption('point');assert.equal(await page.getByLabel('Haze density').isHidden(),true);
  await page.getByRole('button',{name:'Apply fixture'}).click();
  await page.waitForFunction(()=>realm.world.entities.find(e=>e.id==='test-spot').light.type==='point');
  const cleared=await page.evaluate(()=>({haze:realm.world.entities.find(e=>e.id==='test-spot').light.haze,mesh:!!realm.place.scene.getObjectByName('Spotlight haze')}));
  assert.deepEqual(cleared,{haze:0,mesh:false});assert.deepEqual(errors,[]);
  const result={browser:browser.version(),syntheticGenericLot:true,legacyConfigAccepted:true,defaultDensity:0,authoringDensity:.8,persistedAfterReload:true,
    shader:'16 fixed ray samples through a bounded spot volume',pixels,insideCentrePixel:inside,pointLight:cleared,shaderOrPageErrors:errors,
    depth:'Opaque geometry in front of the proxy masks it. Scene depth inside the proxy and shadow maps are not sampled.'};
  if(out)writeFileSync(path.join(out,'spotlight-haze.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
}finally{await browser?.close();await service.close();}
