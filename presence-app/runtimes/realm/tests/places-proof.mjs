import assert from 'node:assert/strict';

export async function checkPlaces(page,report,shot,fallback){
  const tour=report.places={rooms:[],external:0};
  const observe=request=>{if(/^https?:/.test(request.url())&&new URL(request.url()).origin!==new URL(page.url()).origin)tour.external++;};
  page.on('request',observe);
  const actor=await page.evaluate(()=>realm.actor.id);
  const visit=async (name,id)=>{
    await page.locator('#lots').click();
    const panel=page.locator('#panel');
    assert.doesNotMatch(await panel.innerText(),/private control|private design|Explore Presence rooms/i);
    await panel.getByRole('button',{name}).click();
    await page.waitForFunction(({id,fallback})=>realm.world.id===id && (fallback?
      !document.querySelector('#fallback').hidden&&document.querySelector('#schematic').naturalWidth>0&&document.querySelector('#schematic').src.includes(id):
      realm.connected&&realm.place?.fullQualityFrame),{id,fallback},{timeout:45000});
    assert.equal(await page.evaluate(()=>realm.actor.id),actor);
    assert.equal(await page.locator('#scene canvas').count(),fallback?0:1);
    if(id==='doltone')return;
    assert.ok(await page.locator('#event-modes').isHidden());
    assert.ok(await page.locator('#walkthrough').isHidden());
    await shot(id);
    tour.rooms.push(await page.evaluate(()=>({id:realm.world.id,capability:realm.world.capability,draws:realm.place?.renderer.info.render.calls,triangles:realm.place?.renderer.info.render.triangles})));
    await page.locator('#room').click();
  };
  await visit(/Listening Room/,'signal-room');
  const choose=name=>page.locator('#panel').getByRole('button',{name,exact:true}).click();
  await choose('Blue Hour');await choose('Play study');
  await page.getByRole('button',{name:'Pause study'}).waitFor();
  await shot('sleeve');await choose('Pause study');await choose('Close');
  await visit(/Kitchen/,'pantry-kitchen');
  await choose('Counter · Shopping');
  await page.getByLabel('Shopping item').fill('Cinnamon');
  await choose('Add item');await choose('Pick up Cinnamon');
  await choose('Fridge · Notes');
  await page.getByLabel('New note').fill('Tea at six');await choose('Pin note');
  await page.getByText('Tea at six',{exact:true}).waitFor();
  await choose('Table · Bills');await choose('Review split');
  await choose('Doorway · Chores');await choose('Finish watering');
  await choose('Calendar · For you');await shot('pantry-visit');
  assert.ok(await page.getByText('The herbs are watered.').isVisible());
  await choose('Close');
  if(!fallback){
    await page.locator('#views').click();await choose('Fridge notes');
    await page.locator('#scene canvas').click();
    await page.locator('#action').filter({hasText:'Fridge'}).click();
    assert.ok(await page.getByText('Tea at six',{exact:true}).isVisible());
    await shot('pantry-fridge');await choose('Close');
  }
  await visit(/Garage/,'apex-garage');
  await page.getByLabel('Front tyres · psi').press('ArrowRight');
  if(!fallback){
    await choose('By the car');
    await shot('f2004');
    await page.locator('#room').click();
    await choose('Drive Silverstone');
    const read=()=>page.locator('.practice-speed').evaluate(e=>({...e.dataset}));
    const until=(field,value)=>page.waitForFunction(([field,value])=>Math.abs(Number(document.querySelector('.practice-speed')?.dataset[field]))>value,[field,value],{timeout:30000});
    await page.keyboard.down('w');
    await until('throttle',.2);await until('distance',12);
    await page.keyboard.up('w');await shot('drive');
    const peak=await read();
    await page.keyboard.press('c');await page.getByText('View · cockpit').waitFor();
    await page.keyboard.down('a');await until('steer',.003);
    const steering=await read();await page.keyboard.up('a');await shot('cockpit');
    await page.keyboard.down('s');await until('brake',.25);
    await page.waitForFunction(v=>Number(document.querySelector('.practice-speed').dataset.speed)<v-4,Number(peak.speed));
    await page.keyboard.up('s');const stopped=await read();
    await page.keyboard.press('Escape');
    await page.getByText('Resume',{exact:true}).waitFor();
    await page.waitForFunction(()=>document.querySelector('.practice-speed').textContent.includes('Paused'));
    const paused=await read();await page.waitForTimeout(350);assert.deepEqual(await read(),paused);
    await page.getByText('Back to garage',{exact:true}).click();
    await page.getByText(/Last run/).waitFor();await shot('return');
    tour.driving={peak,steering,stopped,paused};
    await choose('Close');
  }else {assert.ok(await page.getByText('Drive Silverstone',{exact:true}).isDisabled());await choose('Close');}
  await visit(/Doltone House/,'doltone');
  assert.equal(tour.external,0);
  page.off('request',observe);
}

export async function checkEventReturn(page,shot){
  await page.locator('.studio-places').click();
  await page.locator('[data-lot="signal-room"]').click();
  await page.locator('.leave-studio').waitFor();await shot('room-from-event');
  await page.getByRole('button',{name:'Keep editing',exact:true}).click();
  await page.locator('.col-card.on').filter({hasText:'Black Tie'}).waitFor();
}
