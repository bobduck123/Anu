// Run against a temporary store. Both people enter through the normal browser UI.
import {mkdtempSync,readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
const root=fileURLToPath(new URL('../',import.meta.url));
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const scratch=mkdtempSync(path.join(os.tmpdir(),'presence-browser-'));
const evidence=process.env.REALM_EVIDENCE || scratch;mkdirSync(evidence,{recursive:true});
const invite=randomBytes(24).toString('hex');
const child=spawn(process.execPath,['server/cli.mjs','--port','0','--db',path.join(scratch,'world.sqlite')],{cwd:root,env:{...process.env,REALM_EDITOR_INVITE:invite},stdio:['ignore','pipe','pipe']});
const lines=createInterface({input:child.stdout});
const errors=[],checks=[];let browser;
try{
  const url=await new Promise((ok,no)=>{
    const timer=setTimeout(()=>no(Error('Local server did not start')),20000);
    child.once('exit',code=>{clearTimeout(timer);no(Error('Server exited '+code));});
    child.stderr.on('data',chunk=>{if(!String(chunk).includes('ExperimentalWarning'))process.stderr.write(chunk);});
    lines.on('line',line=>{const match=line.match(/on (http:\/\/127\.0\.0\.1:\d+)/);if(match){clearTimeout(timer);ok(match[1]);}});
  });
  browser=await chromium.launch({args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
  const a=await browser.newContext({viewport:{width:1080,height:680}}),b=await browser.newContext({viewport:{width:1080,height:680}});
  const editor=await a.newPage(),guest=await b.newPage();
  for(const page of [editor,guest])page.on('pageerror',err=>errors.push(err.message));
  await Promise.all([editor.goto(url+'/?lot=doltone&profile=performance#invite='+invite),guest.goto(url+'/?lot=doltone&profile=performance')]);
  await editor.getByRole('button',{name:'Build',exact:true}).waitFor({timeout:75000});
  await guest.getByText('2 people here',{exact:false}).waitFor({timeout:60000});
  assert.equal(await guest.getByRole('button',{name:'Build',exact:true}).isVisible(),false);checks.push('Two independent sessions see each other. Visitor cannot open Build.');
  await editor.getByRole('button',{name:'Build',exact:true}).click();
  const enter=editor.getByRole('button',{name:'Enter private design'});if(await enter.count()){
    await enter.click();await editor.waitForURL(/lot=doltone-design/);
    await editor.getByText('Here alone · Designer',{exact:true}).waitFor({timeout:65000});
    await editor.getByRole('button',{name:'Build',exact:true}).click();
  }
  const object=editor.getByLabel('Object',{exact:true});await object.selectOption('wed-t1');
  await editor.getByLabel('Finish',{exact:true}).selectOption('wood');await editor.getByText('Finish saved.').waitFor();checks.push('Signed-in designer selected a real banquet table and changed its finish.');
  await editor.getByRole('button',{name:'Undo',exact:true}).click();await editor.getByText('Change undone.').waitFor();
  await editor.getByRole('button',{name:'Redo',exact:true}).click();await editor.getByText('Change restored.').waitFor();
  await editor.reload();await editor.getByRole('button',{name:'Build',exact:true}).click();await editor.getByLabel('Object',{exact:true}).selectOption('wed-t1');
  assert.equal(await editor.getByLabel('Finish',{exact:true}).inputValue(),'wood');checks.push('Undo, redo and a browser reload preserve the authored revision.');
  await editor.getByText('Versions and interchange',{exact:true}).click();
  await editor.getByLabel('Configuration name').fill('Evening rehearsal');await editor.getByRole('button',{name:'Save configuration'}).click();await editor.getByText('Configuration saved.').waitFor();
  const approve=editor.getByRole('button',{name:'Approve this configuration…'});if(await approve.count()){
    editor.once('dialog',d=>d.accept());await approve.click();await editor.getByText(/Local walkthrough revision/).waitFor();checks.push('Designer explicitly approved a local public revision.');
  }
  const paper=await guest.evaluate(async()=>await (await fetch('/api/worlds/doltone')).json());
  assert.equal(paper.world.entities.find(e=>e.id==='wed-t1').material,'wood');
  checks.push('The other browser reads the approved layout revision.');
  assert.deepEqual(errors,[]);await guest.screenshot({path:path.join(evidence,'public-walkthrough.jpg'),type:'jpeg',quality:88});
  await editor.screenshot({path:path.join(evidence,'private-design.jpg'),type:'jpeg',quality:88});
  writeFileSync(path.join(evidence,'browser-proof.json'),JSON.stringify({checks,errors,browser:browser.version()},null,2));console.log(checks.join('\n'));
}catch(error){
  const page=browser?.contexts()[0]?.pages()[0];
  if(page){
    writeFileSync(path.join(evidence,'browser-failure.txt'),(await page.locator('body').innerText()).slice(0,9000)+'\n'+errors.join('\n'));
    await page.screenshot({path:path.join(evidence,'browser-failure.jpg')}).catch(()=>{});
  }
  throw error;
}finally{await browser?.close();lines.close();if(child.exitCode===null){const ended=once(child,'exit');child.kill();await ended;}}
