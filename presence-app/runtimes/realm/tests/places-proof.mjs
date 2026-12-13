import assert from 'node:assert/strict';

export async function checkPlaces(page,report,shot,fallback){
  const find=name=>page.locator(name);
  const tour=report.places={rooms:[],external:0};
  const observe=request=>{if(/^https?:/.test(request.url())&&new URL(request.url()).origin!==new URL(page.url()).origin)tour.external++;};
  page.on('request',observe);
  const before=await page.evaluate(()=>({actor:realm.actor.id,seat:realm.place?.eye.toArray(),revision:realm.revision}));
  await find('#lots').click();await page.getByRole('button',{name:'Explore Presence rooms'}).click();
  await find('.network-map').waitFor();
  const cards=find('.network-stop');
  assert.equal(await cards.count(),6);assert.equal(await find('.network-lot').count(),1);
  assert.doesNotMatch(await find('.network-directory').innerText(),/private-control|private design|signal-room/i);
  await shot('places');
  for(let n=0;n<6;n++){
    const node=cards.nth(n);
    const slug=await node.getAttribute('data-room');
    await node.click();
    const stage=find('.network-stage');
    await stage.locator(':scope > *').first().waitFor();
    if(n<3)await stage.locator(fallback?'.presence-engine-fallback':'[data-active-chamber]').waitFor();
    const text=await stage.innerText();
    assert.ok(text.length>30,slug+' empty room');
    assert.ok(await stage.evaluate(e=>e.scrollWidth<=e.clientWidth+1),slug+' overflow');
    const views=stage.locator('[data-active-chamber]');
    let step;
    if(fallback&&await stage.locator('a[href="#wall"]').count()){
      await stage.locator('a[href="#wall"]').first().click();
      const y=await stage.locator('#wall').evaluate(e=>e.getBoundingClientRect().top);
      assert.ok(y>=54&&y<=98,'The gallery wall must be directly below the navigation');
      tour.reducedMotionAnchor=true;
    }
    if(n<3&&!fallback){
      const dismiss=stage.locator('.onboarding-dismiss');
      if(await dismiss.isVisible())await dismiss.click();
      const initial=await views.getAttribute('data-active-chamber');
      await page.keyboard.press('ArrowUp');
      if(await views.getAttribute('data-active-chamber')===initial){
        await stage.locator('.hud-dir:not([disabled])').first().click();
      }
      await stage.locator('[data-active-chamber]:not([data-active-chamber="'+initial+'"])').waitFor();
      step=[initial,await views.getAttribute('data-active-chamber')];
      if(step[1]==='wall'){
        await stage.locator('[data-slot="current"] .room-object').first().click();
        await stage.locator('.presence-portal-panel-root').waitFor();
        await shot('work-detail');
        await stage.locator('.portal-close').click();
        tour.workOpened=true;
      }
    }
    tour.rooms.push({slug,step,characters:text.length});
    await shot(slug);
    await find('.network-bar button').first().click();await cards.first().waitFor();
  }
  await cards.first().click();await find('.network-bar button').nth(1).click();
  await find('.network-bar button').last().click();await find('dialog.presence-network').waitFor({state:'detached'});
  assert.deepEqual(await page.evaluate(()=>({actor:realm.actor.id,seat:realm.place?.eye.toArray(),revision:realm.revision})),before);
  assert.equal(tour.external,0);
  page.off('request',observe);
  if(!fallback){
    await page.evaluate(()=>{realm.closePanel();realm.select('listening-portal');realm.act();});
    await find('.network-map').waitFor();await page.goBack();
    await find('dialog.presence-network').waitFor({state:'detached'});
    assert.ok(await page.evaluate(()=>realm.connected));
    tour.portalBack=true;
  }
  await page.keyboard.press('Escape');
}

export async function checkEventReturn(page,shot){
  const open=page.locator('.studio-places');
  await open.click();
  await page.locator('.network-stop').first().click();
  await page.locator('.network-stage > *').first().waitFor();await shot('room-from-event');
  await page.locator('.network-bar button').last().click();
  await page.locator('dialog.presence-network').waitFor({state:'detached'});
  await page.locator('.col-card.on').filter({hasText:'Black Tie'}).waitFor();
}
