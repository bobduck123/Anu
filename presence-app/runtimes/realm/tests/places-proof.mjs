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
