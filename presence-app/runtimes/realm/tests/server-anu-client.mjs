import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRealmServer} from "../server/server.mjs";
import {createAnuAuthority} from "../server/anu.mjs";

const {origin,nodeId,headers} = JSON.parse(readFileSync(0,"utf8"));
const world = {schemaVersion:1,id:"proof",realmId:"local",units:"m",visibility:"private",title:"Test lot",
  bounds:[-2,2,-2,2],spawn:{position:[0,1.6,1],target:[0,1,0]},environment:{preset:"day"},entities:[]};
const authority = createAnuAuthority({baseURL:origin,nodeIds:{proof:nodeId}});
const app = createRealmServer({worlds:[world],authority});
const url = await app.listen();
try {
  const sessions = [];
  for (const authorization of headers) {
    const res = await fetch(url+"/api/session", {method:"POST",headers:{"Content-Type":"application/json",authorization},body:"{}"});
    assert.equal(res.status,200);
    sessions.push({cookie:res.headers.get("set-cookie").split(";")[0],actor:(await res.json()).actor.id});
  }
  assert.notEqual(sessions[0].actor,sessions[1].actor);
  const outcomes = [];
  for (const {cookie} of sessions) {
    const res = await fetch(url+"/api/worlds/proof/commands",{method:"POST",headers:{"Content-Type":"application/json",cookie},
      body:JSON.stringify({requestId:"proof-edit",expectedRevision:1,operations:[{type:"environment",patch:{preset:"night"}}]})});
    outcomes.push(res.status);
  }
  assert.deepEqual(outcomes,[200,404]);
  const read = await fetch(url+"/api/worlds/proof",{headers:{cookie:sessions[0].cookie}});
  assert.equal((await read.json()).world.environment.preset,"night");
  console.log(JSON.stringify({source:"Real ANU Flask routes, synthetic identities and private in-memory node",verifiedIdentities:2,
    privateLotOwnerEdit:outcomes[0],crossOwnerPrivateLotReadOrEdit:outcomes[1],ownerReadBack:"night"}));
} finally { await app.close(); }
