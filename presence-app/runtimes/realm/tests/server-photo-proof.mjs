// Browser proof using the real GigOS QR/upload/moderation routes, a synthetic postcard and temporary stores.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {createInterface} from "node:readline";
import {createRequire} from "node:module";
import {once} from "node:events";
import {randomBytes} from "node:crypto";

const root=fileURLToPath(new URL("../",import.meta.url));
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const pilot=process.argv[2];if(!pilot)throw Error("Pass the standalone GigOS Doltone pilot path.");
const scratch=mkdtempSync(path.join(tmpdir(),"realm-private-photo-"));
const evidence=process.env.REALM_EVIDENCE;
if(evidence)mkdirSync(evidence,{recursive:true});
const invite=randomBytes(24).toString("hex"),services=[],checks=[];
let browser;
async function launch(args,env={}){
  const cp=spawn(process.execPath,args,{cwd:root,env:{...process.env,...env},windowsHide:true,stdio:["ignore","pipe","pipe"]});
  services.push(cp);
  const lines=createInterface({input:cp.stdout});
  let error="";cp.stderr.on("data",part=>{error+=String(part);});
  return new Promise((ok,no)=>{
    const timer=setTimeout(()=>no(Error("Could not start fixture service.")),10000);
    cp.once("exit",code=>{clearTimeout(timer);no(Error("Service stopped: "+code+" "+error.slice(-800)));});
    lines.on("line",line=>{const m=line.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);ok(m[0]);}});
  });
}
try{
  const eventPort=process.env.REALM_TEST_EVENT_PORT??"4399";
  const url=await launch(["server/cli.mjs","--port","0","--event-port",eventPort,"--db",path.join(scratch,"realm.sqlite")],{REALM_EDITOR_INVITE:invite});
  await launch(["scripts/event-desk.mjs","--pilot",pilot,"--port",eventPort,"--realm-port",new URL(url).port,"--store",path.join(scratch,"event")]);
  browser=await chromium.launch({args:["--use-angle=d3d11","--ignore-gpu-blocklist","--disable-background-timer-throttling","--disable-renderer-backgrounding"]});
  const context=await browser.newContext({viewport:{width:1200,height:780}});
  const page=await context.newPage(), errors=[];
  context.on("page",p=>p.on("pageerror",e=>errors.push(e.message)));page.on("pageerror",e=>errors.push(e.message));
  await page.goto(url+"/?lot=doltone-design&capture=1&profile=performance#invite="+invite);
  await page.waitForFunction(()=>window.realm?.connected,{},{timeout:75000});
  await page.getByRole("button",{name:"Experience settings"}).click();
  const popup=context.waitForEvent("page");
  await page.getByRole("button",{name:"Open GigOS event desk"}).click();
  const desk=await popup;
  await desk.getByText("Ballroom connected.").waitFor();
  // The desk's normal Save action creates the fixture event under its GigOS synthetic owner.
  await desk.getByRole("button",{name:"Save ballroom layout to this event"}).click();
  await desk.getByText(/Private event version/).waitFor();
  const fixture=await desk.evaluate(async()=>{
    const call=async (route,body)=>{const r=await fetch("/api/"+route,{method:"POST",headers:{"Content-Type":"application/json","x-gigos-demo":"1"},body:JSON.stringify(body)});if(!r.ok)throw Error("GigOS response "+r.status);return r.json();};
    const design=document.getElementById("events").value,{collection}=await call("designs/"+design+"/photo-collections",{title:"Synthetic postcard"});
    const canvas=document.createElement("canvas");canvas.width=256;canvas.height=180;
    const ctx=canvas.getContext("2d");ctx.fillStyle="#d6b285";ctx.fillRect(0,0,256,180);
    ctx.beginPath();ctx.fillStyle="#c55944";ctx.arc(182,66,24,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#48655e";ctx.beginPath();ctx.moveTo(0,140);ctx.bezierCurveTo(75,38,138,240,256,90);ctx.lineTo(256,180);ctx.lineTo(0,180);ctx.fill();
    const blob=await new Promise(ok=>canvas.toBlob(ok,"image/png"));
    const upload="/api/upload/"+collection.tokens[0].token, headers={"content-type":"image/png","x-uploader":"Synthetic QA","x-gigos-demo":"1"};
    const denied=await fetch(upload,{method:"POST",headers,body:blob});
    const yes=await fetch(upload,{method:"POST",headers:{...headers,"x-consent":"yes"},body:blob});
    const submitted=await yes.json();
    if(denied.status!==400 || yes.status!==200 || submitted.status!=="pending")throw Error("Consent/pending assertion failed "+denied.status+" / "+yes.status);
    return {id:submitted.id,design};
  });
  await desk.getByRole("button",{name:"Refresh approved photos"}).click();
  await desk.waitForFunction(()=>document.querySelector("#approved option")?.textContent==="No approved photos");
  checks.push("Guest consent required; pending upload excluded from picker");
  const moderate=async action=>desk.evaluate(async ({id,action})=>{
    const r=await fetch("/api/media/"+id+"/moderate",{method:"POST",headers:{"Content-Type":"application/json","x-gigos-demo":"1"},body:JSON.stringify({action})});if(!r.ok)throw Error("Moderation "+r.status);
  },{id:fixture.id,action});
  await moderate("approve");
  await desk.getByRole("button",{name:"Refresh approved photos"}).click();
  await desk.getByRole("option",{name:/Approved photo 1/}).waitFor({state:"attached"});
  await desk.getByLabel("Ballroom object").selectOption("wed-t1");
  await desk.getByRole("button",{name:"Place private photo"}).click();
  await page.waitForFunction(()=>window.realm?.place?.scene.getObjectByName("Private event photograph"),{},{timeout:20000});
  await page.bringToFront();
  await page.evaluate(()=>{
    const app=window.realm,frame=app.place.scene.getObjectByName("Private event photograph"),{x,y,z}=frame.position;
    const a=app.world.entities.find(e=>e.id==="wed-t1").rotation;
    app.closePanel();app.place.pose({position:[x+Math.sin(a)*.84,y+.08,z+Math.cos(a)*.84],target:[x,y,z]});
  });
  if(evidence)await page.screenshot({path:path.join(evidence,"private-approved-photo.jpg"),type:"jpeg",quality:90});
  checks.push("Approved pixels displayed on a real table-bound 3D print in the authorized designer session");
  const state=await page.evaluate(async()=>{
    const values=[];
    for(const id of ["doltone","doltone-design"])values.push(await(await fetch("/api/worlds/"+id)).json());
    return JSON.stringify(values);
  });
  assert.equal(state.includes(fixture.id),false);assert.equal(state.includes("Synthetic QA"),false);
  assert.equal(state.includes("base64,"),false);checks.push("No private media ID, uploader or pixels in public or private world documents");
  await moderate("remove");
  await page.waitForFunction(()=>!window.realm.place.scene.getObjectByName("Private event photograph"),{},{timeout:12000});
  const removed=await desk.evaluate(async id=>(await fetch("/api/media/"+id)).status,fixture.id);
  assert.equal(removed,404);checks.push("Deletion removed the owner-authorized bytes and cleared the private 3D surface");
  assert.deepEqual(errors,[]);
  const result={checks,rendered:true,privateOnly:true,pageErrors:errors};
  if(evidence)writeFileSync(path.join(evidence,"private-photo-result.json"),JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
}finally{
  await browser?.close();
  for(const cp of services){if(cp.exitCode===null){const stopped=once(cp,"exit");cp.kill();await stopped;}}
  rmSync(scratch,{recursive:true,force:true});
}
