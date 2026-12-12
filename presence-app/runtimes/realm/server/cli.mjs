import {randomBytes} from "node:crypto";
import {mkdirSync} from "node:fs";
import {execFileSync} from "node:child_process";
import path from "node:path";
import {parseArgs} from "node:util";
import {fileURLToPath} from "node:url";
import {createAnuAuthority} from "./anu.mjs";
import {createRealmServer} from "./server.mjs";

const here = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const {values} = parseArgs({options:{
  worlds:{type:"string",default:path.join(here,"worlds")},
  static:{type:"string",default:path.join(here,"dist")},
  db:{type:"string",default:path.join(here,".local","realm.sqlite")},
  port:{type:"string",default:"4398"},
  "event-port":{type:"string",default:"4399"},
  contracts:{type:"string",default:path.join(here,"contracts")},
}});
const resolved = JSON.parse(execFileSync(process.env.REALM_PYTHON || "python",[
  path.join(here,"scripts","manifest.py"),"resolve","--worlds",values.worlds,"--contracts",values.contracts,
],{encoding:"utf8",maxBuffer:32*1024*1024,timeout:15000,windowsHide:true}));
const worlds = resolved.map(r=>r.world);
const fallbacks = new Map(resolved.map(r=>[r.world.id,r.fallback]));
const seedDigests = new Map(resolved.map(r=>[r.world.id,r.digest]));
const privateDesigns = new Map(resolved.filter(r=>r.privateDesign).map(r=>[r.privateDesign,r.world.id]));
const db = path.resolve(values.db);
mkdirSync(path.dirname(db),{recursive:true});
let authority, editorInvite;
if (process.env.REALM_ANU_ORIGIN) {
  if (process.env.REALM_EDITOR_INVITE) throw new Error("Choose either ANU or local invitations.");
  authority = createAnuAuthority({baseURL:process.env.REALM_ANU_ORIGIN,nodeIds:JSON.parse(process.env.REALM_ANU_NODES ?? "{}")});
} else editorInvite = process.env.REALM_EDITOR_INVITE || randomBytes(24).toString("base64url");
const port = Number(values.port);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("Invalid port.");
const app = createRealmServer({worlds,fallbacks,seedDigests,privateDesigns,databasePath:db,staticRoot:values.static,editorInvite,authority,port,eventPort:Number(values["event-port"])});
const url = await app.listen();
console.log(`Presence realm on ${url}\nSpatial store: ${db}`);
if (authority) console.log("Identity and design permission use the configured ANU owner service.");
else if (!process.env.REALM_EDITOR_INVITE) console.log(`Local design invitation: ${url}/#invite=${encodeURIComponent(editorInvite)}`);
else console.log("Design invitation set by the local operator.");
for (const signal of ["SIGINT","SIGTERM"]) process.once(signal, () => void app.close());
