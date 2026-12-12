import path from 'node:path';
import assert from 'node:assert/strict';

export async function arrange({open,data,out,save}){
  const main=await open(1440,900,false,'editor','standard',true);
  const page=main.page;
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const state=()=>page.evaluate(()=>{
    const table=realm.world.entities.find(e=>e.id===realm.selected);
    return {lot:realm.world.id,rev:realm.revision,table:table?.label,
      members:realm.world.entities.filter(e=>table?.group&&e.group===table.group).map(e=>({id:e.id,position:e.position}))};
  });
  const changed=async(before,act)=>{await act();await page.waitForFunction(r=>!realm.busy&&realm.revision>r,before.rev);};
  await click('Arrange');
  await page.getByRole('heading',{name:'Arrange tables'}).waitFor();
  if(['candidate-06','candidate-07'].includes(data.revision))await page.waitForFunction(()=>realm.place.fullQualityFrame,null,{timeout:90000});
  const initial=await state();data.initial=initial;
  data.form=await page.locator('#panel').innerText();
  const target=await page.evaluate(()=>{
    const place=realm.place,selected=realm.entity(),r=place.canvas.getBoundingClientRect();
    for(const entity of realm.world.entities.filter(e=>e.kind==='chair'&&e.group===selected.group)){
      for(const height of [.5,.8,.25]){
        const pt=place.eye.clone().set(entity.position[0],height,entity.position[2]).project(place.camera);
        const x=r.left+(pt.x+1)*r.width/2,y=r.top+(1-pt.y)*r.height/2;
        if(document.elementFromPoint(x,y)===place.canvas&&place.pickId(x,y)===entity.id)return {x,y,label:entity.label};
      }
    }
    return null;
  });
  assert.ok(target,'A chair can be picked from the natural framing');
  await page.screenshot({path:path.join(out,'arrange.jpg'),type:'jpeg',quality:90});
  await page.mouse.move(target.x,target.y);await page.mouse.down();await page.mouse.move(target.x+56,target.y,{steps:12});
  data.preview=await page.evaluate(()=>({ghost:!!realm.place.ghost,table:realm.place.drag?.entity.label}));
  await changed(initial,()=>page.mouse.up());
  const moved=await state();data.drag={target,moved,feedback:await page.locator('#feedback').textContent()};
  const offsets=moved.members.map((e,i)=>e.position.map((v,j)=>Math.round((v-initial.members[i].position[j])*100)/100));
  assert.ok(offsets[0].some(n=>n!==0));assert.ok(offsets.every(d=>JSON.stringify(d)===JSON.stringify(offsets[0])));
  data.groupDelta=offsets[0];
  await changed(moved,()=>click('Undo'));const restored=await state();assert.deepEqual(restored.members,initial.members);
  await changed(restored,()=>click('Move table 25 cm east'));const stepped=await state();
  assert.equal(stepped.members[0].position[0]-restored.members[0].position[0],.25);
  await page.getByLabel('Layout name').fill('Independent reception');
  await changed(stepped,()=>click('Save layout'));data.saved={...await state(),feedback:await page.locator('#feedback').textContent()};save();
  if(['candidate-06','candidate-07'].includes(data.revision)){
    data.styles=[];
    for(const variant of ['ringed','cleared','draped']){
      const beforeStyle=await state();
      await changed(beforeStyle,()=>page.getByLabel('Place settings',{exact:true}).selectOption(variant));
      const row=await page.evaluate(()=>({revision:realm.revision,stored:realm.entity().variant??'draped',notice:document.querySelector('#feedback').textContent}));
      assert.equal(row.stored,variant);
      await page.waitForTimeout(200);
      await page.screenshot({path:path.join(out,'covers-'+variant+'.jpg'),type:'jpeg',quality:90});
      data.styles.push(row);
    }
    save();
  }
  await click('Build');
  await page.getByText('Versions and interchange',{exact:true}).click();
  await click('Load a saved configuration');
  data.savedInList=await page.getByLabel('Saved configurations').inputValue();assert.equal(data.savedInList,'Independent reception');
  const switchState=()=>page.evaluate(()=>realm.world.entities.filter(e=>e.behavior==='switch').map(e=>({id:e.id,label:e.label,position:e.position,light:e.light??null,active:e.active})));
  const before=await switchState(),fixture=before.find(e=>/chandelier/i.test(e.label))??before[0];
  await click('Views');
  await page.getByLabel('Objects in this place',{exact:true}).selectOption(fixture.id);
  await page.locator('#action').click();
  await page.getByText('Adjust this fixture',{exact:true}).click();
  await page.getByLabel('Illumination',{exact:true}).fill('2.25');
  await page.getByLabel('Colour temperature (K)',{exact:true}).fill('6000');
  const fixtureRev=await state();await changed(fixtureRev,()=>click('Apply fixture'));
  const after=await switchState(),newLight=after.find(e=>e.id===fixture.id).light;
  assert.equal(newLight.output,2.25);assert.equal(newLight.kelvin,6000);
  assert.deepEqual(before.filter(e=>e.id!==fixture.id),after.filter(e=>e.id!==fixture.id));
  data.fixture={id:fixture.id,label:fixture.label,before:fixture.light,after:newLight,otherFixturesUnchanged:before.length-1,feedback:await page.locator('#feedback').textContent()};
  save();
  const video=page.video();await main.context.close();await video.saveAs(path.join(out,'arrange-and-fixture.webm'));await video.delete();
}
