import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync, mkdirSync, rmSync, writeFileSync} from "node:fs";
import {get} from "node:http";
import {tmpdir} from "node:os";
import path from "node:path";
import {randomUUID} from "node:crypto";
import {createRealmServer} from "../server/server.mjs";
import {createAnuAuthority} from "../server/anu.mjs";

function table(id, x, z) {
  return {id,label:"Oak table",kind:"table",position:[x,0,z],rotation:0,size:[1,.8,1],material:"wood",editable:true,solid:true,behavior:"none",active:false};
}
const seed = {schemaVersion:1,id:"signal-room",realmId:"presence-local",title:"Signal Room",visibility:"public",units:"m",ownerTenantId:1,
  bounds:[-6,6,-6,6],spawn:{position:[0,1.6,4],target:[0,1,0]},environment:{preset:"day",intensity:1,fixture:1,diffusion:.5},
  entities:[table("table-a",0,0),table("table-b",3,0),{...table("switch",2,2),editable:false,solid:false,behavior:"switch"}]};
const privateSeed = {...seed,id:"private",visibility:"private"};
const servers = new WeakMap();
function temp(t) {
  const dir = mkdtempSync(path.join(tmpdir(),"presence-realm-test-"));
  t.after(async ()=>{
    for (const app of servers.get(t) ?? []) await app.close();
    rmSync(dir,{recursive:true,force:true});
  });
  return dir;
}
async function start(t, options) {
  const app = createRealmServer({worlds:[seed,privateSeed],editorInvite:"operator-fixture",...options});
  const url = await app.listen();
  servers.set(t,[...(servers.get(t) ?? []),app]);
  t.after(()=>app.close());
  return {url,app};
}
async function call(url, route, data, cookie, headers) {
  const response = await fetch(url+route,{method:data === undefined ? "GET" : "POST",
    headers:{"content-type":"application/json",connection:"close",...(cookie ? {cookie} : {}),...headers},body:JSON.stringify(data)});
  const body = response.status === 204 ? null : await response.json();
  return {status:response.status,body,cookie:response.headers.get("set-cookie")?.split(";")[0]};
}
const route = "/api/worlds/signal-room";
const session = (url, edit) => call(url,"/api/session",edit ? {invite:"operator-fixture"} : {});
const change = (url, cookie, revision, ...operations) => call(url,route+"/commands",{requestId:randomUUID(),expectedRevision:revision,operations},cookie);
const move = x => ({type:"move",id:"table-a",position:[x,0,0]});

async function events(t,url,id,cookie) {
  const controller = new AbortController(); t.after(()=>controller.abort());
  const r = await fetch(url+"/api/worlds/"+id+"/events",{headers:{cookie},signal:controller.signal});
  assert.equal(r.status,200);
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffered = "";
  async function next(event, accept = () => true) {
    const timeout = setTimeout(()=>controller.abort("Missing SSE " + event),4000);
    try {
      for (;;) {
        let boundary = buffered.indexOf("\n\n");
        while (boundary === -1) {
          const {done,value} = await reader.read();
          if (done) throw Error("Event stream closed");
          buffered += value; boundary = buffered.indexOf("\n\n");
        }
        const entry = buffered.slice(0,boundary); buffered = buffered.slice(boundary+2);
        const match = /^event: ([^\n]+)\ndata: (.*)$/s.exec(entry);
        if (match?.[1] === event) { const data = JSON.parse(match[2]); if (accept(data)) return data; }
      }
    } finally { clearTimeout(timeout); }
  }
  return {next,close:()=>controller.abort()};
}

test("sessions distinguish visitors from collaborators and keep a private lot out of discovery", async t => {
  const {url} = await start(t);
  assert.equal((await call(url,route)).status,401);
  const visitor = await session(url,false), owner = await session(url,true);
  assert.notEqual(visitor.body.actor.id, owner.body.actor.id);
  assert.equal((await call(url,"/api/session",{},visitor.cookie)).body.actor.id,visitor.body.actor.id);
  assert.equal((await call(url,"/api/session",{role:"designer"})).status,422);
  assert.equal((await call(url,"/api/session",{invite:"incorrect"})).status,403);
  assert.equal((await call(url,route+"/commands",{expectedRevision:1,requestId:"visitor",operations:[move(1)]},visitor.cookie)).status,403);
  assert.deepEqual((await call(url,"/api/worlds",undefined,visitor.cookie)).body.worlds.map(w=>w.id),["signal-room"]);
  assert.equal((await call(url,"/api/worlds/private",undefined,visitor.cookie)).status,404);
  assert.equal((await call(url,"/api/worlds/private",undefined,owner.cookie)).status,200);
  assert.equal((await call(url,"/api/session",{},undefined,{Origin:"http://elsewhere.test"})).status,403);
});

test("20 local writers contend on each of 20 successive revisions", async t => {
  const dir=temp(t);
  const {url}=await start(t,{databasePath:path.join(dir,"race.sqlite")});
  const writers=await Promise.all(Array.from({length:20},()=>session(url,true)));
  assert.equal(new Set(writers.map(w=>w.body.actor.id)).size,20);
  for(let revision=1;revision<=20;revision++){
    // Each writer can issue 24 commands per second including exact retries.
    // Bound the worst case to 20 writes per writer in each window.
    if(revision===11)await new Promise(resolve=>setTimeout(resolve,1001));
    const target=revision%2 ? 1 : -1;
    const requests=writers.map(()=>({requestId:randomUUID(),expectedRevision:revision,operations:[move(target)]}));
    const submit=i=>call(url,route+"/commands",requests[i],writers[i].cookie);
    const results=await Promise.all(writers.map((_,i)=>submit(i)));
    assert.equal(results.filter(r=>r.status===200).length,1);
    assert.equal(results.filter(r=>r.status===409&&r.body.error==="VERSION_CONFLICT").length,19,JSON.stringify(results.map(r=>[r.status,r.body.error])));
    const winner=results.findIndex(r=>r.status===200);
    assert.equal((await submit(winner)).body.appliedRevision,revision+1);
    const read=await call(url,route,undefined,writers[(winner+1)%20].cookie);
    assert.equal(read.body.revision,revision+1);
    assert.equal(read.body.world.entities[0].position[0],target);
  }
});

test("one writer wins each revision; exact retries are idempotent; rejected batches are atomic", async t => {
  const {url} = await start(t);
  const a = await session(url,true), b = await session(url,true);
  const request = {requestId:"first",expectedRevision:1,operations:[move(1)]};
  const concurrent = await Promise.all([a,b].map(s=>call(url,route+"/commands",request,s.cookie)));
  assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,409]);
  const actor = concurrent[0].status === 200 ? a : b;
  assert.equal((await call(url,route+"/commands",request,actor.cookie)).body.appliedRevision,2);
  assert.equal((await call(url,route+"/commands",{...request,operations:[move(2)]},actor.cookie)).body.error,"REQUEST_CONFLICT");
  const failed = await change(url,actor.cookie,2,{type:"material",id:"table-a",material:"brass"},move(3));
  assert.equal(failed.body.error,"COLLISION");
  const read = await call(url,route,undefined,actor.cookie);
  assert.equal(read.body.revision,2); assert.equal(read.body.world.entities[0].material,"wood");
  assert.equal((await change(url,actor.cookie,2,move(7))).body.error,"BOUNDS");
  assert.equal((await change(url,actor.cookie,2,{type:"resize",id:"switch",size:[1,1,1]})).status,403);
  assert.equal((await change(url,actor.cookie,2,{type:"switch-owner",ownerTenantId:7})).status,422);
});

test("snapshots, undo, redo, owner-aware history and scoped creation persist after restart",async t => {
  const dir = temp(t), databasePath = path.join(dir,"world.sqlite");
  const first = await start(t,{databasePath});
  const {url} = first, owner = await session(url,true), other = await session(url,true);
  const c = (...ops) => change(url,owner.cookie,rev++,...ops);
  let rev = 1;
  assert.equal((await c({type:"add",entity:table("new-table",-3,0)})).status,200);
  assert.equal((await c({type:"snapshot",name:"Evening rehearsal"})).status,200);
  assert.equal((await c({type:"group",id:"new-table",group:"stage-left"},{type:"rotate",id:"new-table",rotation:.5},{type:"resize",id:"new-table",size:[1.3,.8,1]})).status,200);
  assert.equal((await c({type:"remove",id:"new-table"})).status,200);
  assert.equal((await change(url,other.cookie,rev,{type:"undo"})).body.error,"HISTORY_OWNER");
  assert.equal((await c({type:"undo"})).body.world.entities.at(-1).group,"stage-left");
  assert.equal((await c({type:"redo"})).body.world.entities.length,3);
  assert.equal((await c({type:"restore",name:"Evening rehearsal"})).body.world.entities.at(-1).group,undefined);
  assert.equal((await c({type:"environment",patch:{preset:"night",diffusion:.2}},{type:"interact",id:"switch"})).body.world.entities[2].active,true);
  const port = Number(new URL(url).port); await first.app.close();
  const second = await start(t,{databasePath,port});
  const restored = (await call(second.url,route,undefined,owner.cookie)).body;
  assert.equal(restored.actor.id,owner.body.actor.id);
  assert.equal(restored.world.environment.preset,"night"); assert.equal(restored.revision,rev);
  assert.equal((await call(second.url,route+"/snapshots",undefined,owner.cookie)).body.snapshots[0].name,"Evening rehearsal");
  assert.equal((await call(second.url,route+"/snapshots",undefined,(await session(second.url,false)).cookie)).status,403);
});

test("two browsers receive authoritative world and pose updates; voice requires mutual consent in the same lot",async t => {
  const {url} = await start(t);
  const a = await session(url,true), b = await session(url,false), c = await session(url,true);
  const ea = await events(t,url,"signal-room",a.cookie), eb = await events(t,url,"signal-room",b.cookie);
  const ec = await events(t,url,"private",c.cookie);
  assert.equal((await ea.next("world")).revision,1);
  assert.equal((await ea.next("peers",v=>v.peers.length===1)).peers[0].id,b.body.actor.id);
  assert.equal((await eb.next("world")).revision,1);
  assert.equal((await ec.next("world")).revision,1);
  assert.equal((await call(url,route+"/pose",{position:[-1,1.6,1],yaw:.6},b.cookie)).status,204);
  assert.deepEqual((await ea.next("peers",v=>v.peers[0]?.yaw===.6)).peers[0].position,[-1,1.6,1]);
  assert.equal((await change(url,a.cookie,1,move(1))).status,200);
  assert.equal((await eb.next("world")).revision,2);
  const offer = {to:b.body.actor.id,description:{type:"offer",sdp:"synthetic-test-offer"}};
  assert.equal((await call(url,route+"/signal",offer,a.cookie)).status,403);
  for (const actor of [a,b]) assert.equal((await call(url,route+"/voice",{enabled:true},actor.cookie)).status,204);
  assert.equal((await call(url,route+"/signal",offer,a.cookie)).status,204);
  assert.equal((await eb.next("signal")).from,a.body.actor.id);
  assert.equal((await call(url,"/api/worlds/private/voice",{enabled:true},c.cookie)).status,204);
  assert.equal((await call(url,route+"/signal",{...offer,to:c.body.actor.id},a.cookie)).status,403);
  assert.equal((await call(url,route+"/voice",{enabled:false},b.cookie)).status,204);
  assert.equal((await call(url,route+"/signal",offer,a.cookie)).status,403);
  eb.close();
  await ea.next("peers",v=>v.peers.length===0);
  const returned = await events(t,url,"signal-room",b.cookie);
  assert.equal((await returned.next("world")).revision,2);
  assert.equal((await ea.next("peers",v=>v.peers.length===1)).peers[0].voice,false);
});

test("ANU owner adapter rechecks upstream lot permission on each mutation and never falls back to invitations",async t => {
  let allowed = true, offline = false;
  const requests = [];
  const authority = createAnuAuthority({baseURL:"https://anu.example.test",nodeIds:{"signal-room":81},fetchImpl:async (url, options) => {
    requests.push([url.pathname, options.headers.Authorization]);
    if (offline) throw Error("offline");
    if (options.headers.Authorization !== "Bearer valid-anu-token") return new Response(null,{status:401});
    if (url.pathname === "/api/profiles/me") return Response.json({ok:true,data:{profile:{id:17,email:"private@example.test"}}});
    return allowed ? Response.json({ok:true,data:{id:81}}) : new Response(null,{status:403});
  }});
  const {url} = await start(t,{authority,editorInvite:undefined});
  const s = await call(url,"/api/session",{},undefined,{Authorization:"Bearer valid-anu-token"});
  assert.equal(s.body.actor.id,"anu-17"); assert.equal(JSON.stringify(s.body).includes("private@"),false);
  assert.equal((await change(url,s.cookie,1,move(1))).status,200);
  allowed = false;
  assert.equal((await change(url,s.cookie,2,move(2))).status,403);
  assert.equal((await call(url,route,undefined,s.cookie)).body.permissions.edit,false);
  offline = true;
  assert.equal((await change(url,s.cookie,2,move(2))).status,503);
  assert.equal((await session(url,true)).status,403);
  assert.ok(requests.every(r=>r[1] === "Bearer valid-anu-token"));
});

test("static serving confines files and supports ranged media reads",async t=>{
  const dir = temp(t), root = path.join(dir,"dist"); mkdirSync(root);
  writeFileSync(path.join(root,"index.html"),"<!DOCTYPE html><title>Room</title>");
  writeFileSync(path.join(root,"audio.wav"),"12345678");
  assert.throws(()=>createRealmServer({worlds:[seed],host:"0.0.0.0"}),/loopback/);
  assert.throws(()=>createRealmServer({worlds:[seed],staticRoot:root,databasePath:path.join(root,"world.json")}),/outside/);
  const {url} = await start(t,{staticRoot:root});
  const document = await fetch(url);
  assert.equal(document.status,200);
  const connect = document.headers.get("content-security-policy").split(";").map(s=>s.trim()).find(s=>s.startsWith("connect-src "));
  assert.equal(connect,"connect-src 'self' blob:","GLB embedded images need blob fetches; remote origins stay excluded");
  const chunk = await fetch(url+"/audio.wav",{headers:{Range:"bytes=2-4"}});
  assert.equal(chunk.status,206); assert.equal(await chunk.text(),"345");
  assert.equal((await fetch(url+"/.env")).status,404);
  const status = await new Promise((ok,no)=>get(url+"/api/worlds",{headers:{Host:"unknown.example.test"}},res=>{res.resume();ok(res.statusCode);}).on("error",no));
  assert.equal(status,403);
});

test("private design migration preserves earlier edits; only explicit, scoped approval changes the walkthrough",async t=>{
  const dir=temp(t), databasePath=path.join(dir,"fixture.sqlite");
  const old=await start(t,{databasePath}), a=await session(old.url,true), b=await session(old.url,false);
  assert.equal((await change(old.url,a.cookie,1,move(1))).status,200);
  const port=Number(new URL(old.url).port); await old.app.close();
  const {url}=await start(t,{databasePath,port,privateDesigns:new Map([["signal-design","signal-room"]])});
  const draft="/api/worlds/signal-design";
  const pub=(await call(url,route,undefined,a.cookie)).body;
  assert.equal(pub.permissions.edit,false); assert.equal(pub.permissions.designLot,"signal-design");
  assert.equal((await call(url,draft,undefined,b.cookie)).status,404);
  const initial=(await call(url,draft,undefined,a.cookie)).body;
  assert.equal(initial.world.entities[0].position[0],1); assert.equal(initial.approval.publicRevision,2);
  assert.equal((await change(url,a.cookie,2,move(-1))).status,403);
  const edit={requestId:"private-move",expectedRevision:1,operations:[move(-1)]};
  assert.equal((await call(url,draft+"/commands",edit,a.cookie)).status,200);
  const snapshot=await call(url,route,undefined,b.cookie);
  assert.equal(snapshot.body.revision,2); assert.equal(snapshot.body.world.entities[0].position[0],1);
  const approval={requestId:"a-approved",action:"approve",expectedRevision:2,expectedPublicRevision:2};
  assert.equal((await call(url,draft+"/promote",approval,b.cookie)).status,404);
  assert.equal((await call(url,draft+"/promote",{...approval,target:"private"},a.cookie)).status,422);
  assert.equal((await call(url,draft+"/promote",{...approval,expectedRevision:1},a.cookie)).status,409);
  assert.equal((await call(url,draft+"/promote",{...approval,expectedPublicRevision:1},a.cookie)).status,409);
  const stream=await events(t,url,"signal-room",b.cookie); assert.equal((await stream.next("world")).revision,2);
  const approved=await call(url,draft+"/promote",approval,a.cookie);
  assert.equal(approved.body.publicRevision,3); assert.equal(approved.body.canRevert,true);
  const edition=await stream.next("world");
  assert.equal(edition.world.entities[0].position[0],-1); assert.equal(edition.world.id,"signal-room");
  assert.equal(edition.world.visibility,"public"); assert.equal(edition.world.sourceLotId,undefined);
  assert.equal((await call(url,draft+"/promote",approval,a.cookie)).body.replay,true);
  const revert={requestId:"a-revert",action:"revert",expectedRevision:2,expectedPublicRevision:3};
  assert.equal((await call(url,draft+"/promote",revert,a.cookie)).body.publicRevision,4);
  assert.equal((await call(url,route,undefined,b.cookie)).body.world.entities[0].position[0],1);
  assert.equal((await call(url,draft,undefined,a.cookie)).body.world.entities[0].position[0],-1);
  assert.equal((await call(url,draft+"/promote",{...revert,requestId:"again",expectedPublicRevision:4},a.cookie)).status,409);
});
