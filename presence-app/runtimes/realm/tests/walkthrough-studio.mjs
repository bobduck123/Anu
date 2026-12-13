import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {once} from 'node:events';
import path from 'node:path';
import assert from 'node:assert/strict';

// Use the actual Studio route and its existing E2E session fixture. Forward
// only scoped API requests to real in-memory Flask with the synthetic JWT.
export async function checkStudio(browser,config,out){
  const dir=path.resolve('../..');
  process.chdir(dir);
  const require=createRequire(import.meta.url);
  Object.assign(process.env,{NEXT_PUBLIC_API_BASE:'',NEXT_PUBLIC_ENABLE_E2E_AUTH_MOCK:'true',
    NEXT_TELEMETRY_DISABLED:'1',NEXT_PUBLIC_SUPABASE_URL:'https://presence-e2e.supabase.test',
    NEXT_PUBLIC_SUPABASE_ANON_KEY:'presence-e2e-public-key'});
  const next=require('next')({dev:true,webpack:true,dir,hostname:'127.0.0.1'});
  await next.prepare();
  const handler=next.getRequestHandler();
  const studio=createServer((req,res)=>handler(req,res));
  studio.listen(0,'127.0.0.1');await once(studio,'listening');
  const base='http://127.0.0.1:'+studio.address().port;
  const page=await browser.newPage({viewport:{width:1280,height:840}});
  page.setDefaultTimeout(60000);
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.name);console.log('Studio exception',e.name);});
  const pilot='/api/presence/owner/nodes/'+config.nodeId;
  let update;
  await page.route('**/*',async route=>{
    const target=new URL(route.request().url());
    if(target.origin!==base)return route.abort();
    if(!target.pathname.startsWith('/api/presence/owner/'))return route.continue();
    const method=route.request().method();
    if(!((method==='GET'&&[pilot,pilot+'/enquiries'].includes(target.pathname))||
         (method==='PATCH'&&update&&target.pathname===update)))return route.abort();
    const upstream=await route.fetch({url:'http://127.0.0.1:'+config.port+target.pathname,
      headers:{...config.owner,'content-type':route.request().headers()['content-type']||'application/json'},maxRedirects:0});
    if(target.pathname===pilot+'/enquiries'){
      const rows=(await upstream.json()).data;
      assert.equal(rows.length,1);
      update='/api/presence/owner/enquiries/'+rows[0].id;
    }
    console.log('Owner API',route.request().method(),upstream.status());
    if(route.request().method()==='PATCH')assert.equal((await upstream.json()).data.status,'replied');
    await route.fulfill({response:upstream});
  });
  await page.addInitScript(()=>localStorage.setItem('presence:e2e:access_token','e2e-fixture'));
  const shot=label=>page.screenshot({path:path.join(out,label+'.jpg'),quality:90});
  try{
    await page.goto(base+'/studio/'+config.nodeId+'/enquiries',{waitUntil:'domcontentloaded'});
    const viewings=page.getByRole('button',{name:/Viewings\s*1/i});
    await viewings.click();
    const entry=page.getByRole('button',{name:/Fixture Visitor/});
    assert.equal(await entry.count(),1);await entry.click();await page.getByRole('button',{name:'Mark replied'}).waitFor();await shot('inbox');
    await page.getByRole('button',{name:'Mark replied'}).click();
    await page.getByText('replied',{exact:true}).waitFor();
    await page.reload({waitUntil:'domcontentloaded'});await viewings.click();await page.getByText('replied',{exact:true}).waitFor();
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    await shot('replied');assert.deepEqual(errors,[]);
  }catch(error){await shot('studio-error');throw error;}
  finally{await page.close();studio.closeAllConnections();studio.close();await next.close();}
}
