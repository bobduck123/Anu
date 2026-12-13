import assert from 'node:assert/strict';

export async function checkEventStudio(page,url,report,shot,fallback){
  const one=s=>page.locator(s);
  const mode=id=>one('[data-app-mode="'+id+'"]').click();
  const panel=name=>one('.rail-btn[title="'+name+'"]').click();
  const check=report.events={};
  const sameOrigin=()=>assert.equal(new URL(page.url()).origin,url);
  const width=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const req=page.context().request;
  assert.equal((await req.get(url+'/ballroom/evidence/index.html')).status(),404);
  assert.equal((await req.post(url+'/ballroom/api/session',{headers:{origin:'https://other.test'}})).status(),403);
  assert.equal((await req.get(url+'/ballroom/api/designs')).status(),401);
  await one('#event-modes a').first().click();
  if(fallback){
    await one('#fallback img.fallback-plan').waitFor();
    await page.getByRole('button',{name:'Corporate theatre'}).click();
    await one('img.fallback-plan').evaluate(img=>img.decode());await one('#walkthrough').waitFor();
    await shot('plan');await width();check.plan=true;sameOrigin();return;
  }
  page.setDefaultTimeout(30000);
  await one('.daystrip').waitFor();await one('.role-select option[value="u-client"]').waitFor({state:'attached'});
  sameOrigin();await width();
  check.atmospheres=await one('.day-stop').count();assert.equal(check.atmospheres,7);
  await one('body[data-stage=ready]').waitFor();await shot('experience');
  for(const id of ['soft-morning','reception-daylight','golden-hour','evening-dinner','candlelit-speeches','first-dance','celebration']){
    await one('[data-atmosphere="'+id+'"]').click();
    await one('[data-atmosphere="'+id+'"].active').waitFor();
    if(id==='golden-hour'||id==='first-dance')await shot(id);
  }
  await one('[data-pop=explore]').click();
  assert.ok(await one('.exp-pop .pop-item').count()>=7);await one('.exp-pop .pop-item').nth(1).click();
  await one('[data-cinema]').click();await one('.cinema').waitFor();await shot('film');
  await page.keyboard.press('Escape');await one('.cinema').waitFor({state:'hidden'});check.film=true;
  await mode('design');await one('.col-card').first().waitFor();
  assert.equal(await one('.col-card').count(),4);
  await page.getByRole('button',{name:'Apply Black Tie',exact:true}).click();
  await one('.col-card.on').filter({hasText:'Black Tie'}).waitFor();
  await shot('collections');
  if(report.places)await (await import('./places-proof.mjs')).checkEventReturn(page,shot);
  else {
    assert.equal(await one('.studio-places').count(),0);
    assert.equal((await req.get(url+'/ballroom/doors.js')).status(),404);
  }
  await one('[aria-label="Undo (Ctrl+Z)"]').click();assert.equal(await one('.col-card.on').filter({hasText:'Black Tie'}).count(),0);
  await one('[aria-label="Redo (Ctrl+Y)"]').click();await one('.col-card.on').filter({hasText:'Black Tie'}).waitFor();
  check.panels=[];
  for(const label of ['Add','Events','Lighting','Studio','Materials','Photos','Timeline','Seating','List editor','Versions']){
    await panel(label);await one('.panel:not([hidden]) h2').first().waitFor();
    check.panels.push([label,await one('.panel h2').first().innerText()]);
    if(['Lighting','Seating','Studio'].includes(label))await shot(label.toLowerCase());
  }
  await mode('reserve');const total=one('.rs-total-n');
  check.quote=[await total.innerText()];
  await one('input[aria-label="Guests"]').fill('173');await one('input[aria-label="Guests"]').press('Tab');
  // The original wedding quote follows seats. A catering addition changes its total.
  assert.equal(await total.innerText(),check.quote[0]);
  await one('.rs-addons input[type=checkbox]').first().check();
  await page.waitForFunction(before=>document.querySelector('.rs-total-n')?.innerText!==before,check.quote[0]);
  check.quote.push(await total.innerText());assert.notEqual(...check.quote);await total.scrollIntoViewIfNeeded();await shot('reserve');
  await one('.mast-btn[title^="Save"]').click();
  await page.waitForURL(/design=/);
  await one('.shared-return').click();await one('#event-modes').waitFor();
  await page.getByText('Resume event',{exact:true}).click();
  await one('.col-card.on').filter({hasText:'Black Tie'}).waitFor();
  await mode('reserve');assert.equal(await one('input[aria-label="Guests"]').inputValue(),'173');
  check.resume=true;
  await mode('operate');await one('.role-select').selectOption('u-staff');
  await one('.rail-btn[title="Staff"]').waitFor();await panel('Handover');await shot('operate');
  await one('.mast-btn[title^="Staff"]').click();await one('.present-dock').waitFor();await shot('present');
  if(report.places){
    await one('.present-dock .pd-btn.primary').click();
    await one('.proposal-doc').waitFor({timeout:60000});
    check.proposalShots=await one('.proposal-doc img').evaluateAll(async imgs=>{
      await Promise.all(imgs.map(img=>img.decode()));return imgs.filter(img=>img.naturalWidth>0).length;
    });
    assert.equal(check.proposalShots,4);await shot('proposal');
    await one('[aria-label="Close proposal"]').click();
  }
  await page.goto(url+'/ballroom/');await one('body[data-stage=ready]').waitFor();
  await page.setViewportSize({width:390,height:844});await width();await shot('phone');
  await page.setViewportSize({width:320,height:710});await width();await shot('narrow');
  await page.setViewportSize({width:1440,height:900});
  await one('.role-select').selectOption('u-client');await one('#walkthrough').waitFor();
  check.sameOrigin=true;
}
