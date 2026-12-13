import http from "node:http";
import {createHash, timingSafeEqual} from "node:crypto";
import {createReadStream, realpathSync, statSync} from "node:fs";
import path from "node:path";
import {pipeline} from "node:stream/promises";
import {insideLot, keysOnly, RealmError, requireCondition} from "./operations.mjs";
import {RealmStore, SESSION_SECONDS} from "./store.mjs";

const mime = {".html":"text/html; charset=utf-8",".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",".json":"application/json",".woff2":"font/woff2",".wasm":"application/wasm",".glb":"model/gltf-binary",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp",".png":"image/png",".svg":"image/svg+xml",".mp3":"audio/mpeg",".ogg":"audio/ogg",".wav":"audio/wav",".webm":"video/webm",".hdr":"application/octet-stream",".ktx2":"image/ktx2",".bin":"application/octet-stream",".ico":"image/x-icon"};
const sha = value => createHash("sha256").update(value).digest();
const equalSecret = (a,b) => typeof a === "string" && typeof b === "string" && timingSafeEqual(sha(a), sha(b));
const publicActor = ({id,name}) => ({id,name});
function headers(res) {
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Referrer-Policy","no-referrer");
  res.setHeader("Cache-Control","no-store");
  // Three's image loader fetches object URLs for textures embedded inside an already loaded GLB.
  res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
}
function json(res, status, body) {
  res.writeHead(status, {"Content-Type":"application/json; charset=utf-8"});
  res.end(JSON.stringify(body));
}
async function readBody(req) {
  requireCondition(/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] ?? ""), "Send JSON.", 415, "CONTENT_TYPE");
  const buffers = [];
  let length = 0;
  for await (const part of req) {
    length += part.length;
    requireCondition(length <= 128 * 1024, "Request too large.", 413, "TOO_LARGE");
    buffers.push(part);
  }
  try { return JSON.parse(Buffer.concat(buffers).toString()); }
  catch { throw new RealmError(400, "INVALID_JSON", "Malformed JSON."); }
}
async function serveStatic(req, res, root, pathname) {
  requireCondition(root && ["GET","HEAD"].includes(req.method), "Resource unavailable.", 404, "NOT_FOUND");
  const fragment = decodeURIComponent(pathname).slice(1) || "index.html";
  requireCondition(!/[\\:\x00]/.test(fragment) && fragment.split("/").every(s => s && !s.startsWith(".")), "Resource unavailable.", 404, "NOT_FOUND");
  let target, info;
  try { target = realpathSync(path.join(root,fragment)); info = statSync(target); }
  catch { throw new RealmError(404, "NOT_FOUND","Resource unavailable."); }
  const relative = path.relative(root, target);
  const type = relative === "THIRD-PARTY-NOTICES.txt" ? "text/plain; charset=utf-8" : mime[path.extname(target).toLowerCase()];
  requireCondition(type && relative && !relative.startsWith("..") && !path.isAbsolute(relative) && info.isFile(), "Resource unavailable.", 404, "NOT_FOUND");
  let start = 0, end = info.size - 1, status = 200;
  if (req.headers.range) {
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
    requireCondition(range, "Unsupported range.", 416, "RANGE");
    start = Number(range[1]); end = range[2] ? Math.min(Number(range[2]), end) : end;
    requireCondition(Number.isSafeInteger(start) && Number.isSafeInteger(end) && start <= end && start < info.size, "Unsupported range.", 416, "RANGE");
    res.setHeader("Content-Range", `bytes ${start}-${end}/${info.size}`); status = 206;
  }
  res.writeHead(status, {"Content-Type":type,"Accept-Ranges":"bytes","Content-Length":end-start+1});
  if (req.method === "HEAD" || !info.size) return res.end();
  await pipeline(createReadStream(target,{start,end}),res);
}

/** Loopback realm service. An ANU authority and a local editor invite are mutually exclusive. */
export function createRealmServer({worlds, fallbacks = new Map(), seedDigests, privateDesigns = new Map(), databasePath = ":memory:", staticRoot, editorInvite, authority, walkthrough, localStudio, port = 0, eventPort = 4399, host = "127.0.0.1"} = {}) {
  if(!Number.isInteger(eventPort)||eventPort<1||eventPort>65535)throw Error("Invalid local event desk port.");
  if (!["127.0.0.1","::1"].includes(host)) throw new Error("Realm service requires a loopback bind.");
  if (authority && editorInvite) throw new Error("Use one authority mode.");
  if(localStudio && (authority || databasePath!==":memory:" || !walkthrough)) throw Error("Event rehearsal requires a disposable local pilot.");
  const root = staticRoot ? realpathSync(staticRoot) : null;
  if (root && databasePath !== ":memory:") {
    const relative = path.relative(root, path.resolve(databasePath));
    if (!relative.startsWith(".." + path.sep) && !path.isAbsolute(relative)) throw new Error("Database must be outside served assets.");
  }
  const installations = new Map(worlds.map(world=>[world.id,world]));
  const designByPublic = new Map();
  const digests = seedDigests && new Map(seedDigests);
  for (const [draft,target] of privateDesigns) {
    const base = installations.get(target);
    if (!base || base.visibility !== "public" || installations.has(draft) || designByPublic.has(target)) throw new Error("Invalid draft installation.");
    installations.set(draft,{...base,id:draft,title:`${base.title} · Private design`,visibility:"private",sourceLotId:target});
    designByPublic.set(target,draft);
    if (digests) digests.set(draft,digests.get(target));
  }
  const store = new RealmStore(databasePath,[...installations.values()],digests,privateDesigns);
  const streams = new Map(), bearerSessions = new Map(), rates = new Map();
  let closed = false;
  let cookieName;
  function limit(bucket, maximum, ms) {
    const now = Date.now(), entry = rates.get(bucket);
    if (!entry || entry.until <= now) rates.set(bucket, {n:1,until:now+ms});
    else { requireCondition(entry.n < maximum, "Please wait before trying again.", 429, "RATE_LIMIT"); entry.n++; }
  }
  function emit(peer, event, body) {
    if (peer.res.destroyed || peer.res.writableEnded) return;
    if (event === "world") {
      if (body.revision <= (peer.lastRevision ?? 0)) return;
      peer.lastRevision = body.revision;
    }
    // Drop slow transports; EventSource reconnect obtains the authoritative snapshot.
    if (peer.res.writableLength > 512 * 1024) { peer.res.destroy(); return; }
    peer.res.write(`event: ${event}\ndata: ${JSON.stringify(body)}\n\n`);
  }
  function peersIn(worldId) { return [...streams.values()].filter(p => p.worldId === worldId); }
  async function audience(worldId) {
    const peers = peersIn(worldId);
    if (!authority || installations.get(worldId).visibility === "public") return peers;
    const allowed = await Promise.all(peers.map(async p => {
      try { return p.session.expires > Date.now() && await canEdit(p.session,worldId,p.token); }
      catch { return false; }
    }));
    return peers.filter((p,i)=>{
      if (streams.get(p.session.id) !== p) return false;
      if (allowed[i]) return true;
      unregister(p); return false;
    });
  }
  async function sendPeers(worldId) {
    const peers = await audience(worldId);
    const data = peers.map(p => ({...publicActor(p.session), ...p.pose,voice:p.voice}));
    for (const p of peers) emit(p,"peers",{peers:data.filter(other => other.id !== p.session.id)});
  }
  function unregister(peer) {
    if (streams.get(peer.session.id) !== peer) return false;
    streams.delete(peer.session.id);
    peer.res.end(); return true;
  }
  function drop(peer) {
    if (unregister(peer) && !closed) void sendPeers(peer.worldId);
  }
  async function canEdit(session, worldId, token) {
    if (authority) return session.mode === "anu" && authority.canEdit(privateDesigns.get(worldId) ?? worldId, bearerSessions.get(token)?.bearer);
    return session.mode === "designer";
  }
  async function permission(session, world, token) {
    const edit = await canEdit(session, world.id, token);
    requireCondition(world.visibility === "public" || edit, "World unavailable.", 404, "NOT_FOUND");
    const draft = designByPublic.get(world.id);
    return {edit:edit && !draft,interact:true,...(edit && draft ? {designLot:draft} : {})};
  }
  const timer = setInterval(async () => {
    for (const [k,r] of rates) if (r.until <= Date.now()) rates.delete(k);
    for (const [k,record] of bearerSessions) if (record.expires <= Date.now()) bearerSessions.delete(k);
    for (const peer of [...streams.values()]) {
      try {
        if (peer.session.expires <= Date.now()) { drop(peer); continue; }
        if (peer.private && !await canEdit(peer.session,peer.worldId,peer.token)) { drop(peer); continue; }
        if (!peer.res.destroyed) peer.res.write(": keep-alive\n\n");
      } catch { drop(peer); }
    }
  }, 15000);
  timer.unref();

  const server = http.createServer(async (req,res) => {
    try {
      headers(res);
      const address = server.address();
      const allowedHosts = new Set(["127.0.0.1","localhost","[::1]"].map(h => `${h}:${address.port}`));
      requireCondition(allowedHosts.has(req.headers.host), "Unknown host.", 403, "DENIED");
      if (req.headers.origin) requireCondition(req.headers.origin === `http://${req.headers.host}`, "Cross-origin request denied.", 403, "DENIED");
      if (req.headers["sec-fetch-site"] === "cross-site" && req.url.startsWith("/api/")) throw new RealmError(403,"DENIED","Cross-site request denied.");
      const url = new URL(req.url, `http://${req.headers.host}`);
      if (localStudio && url.pathname.startsWith("/ballroom/")) {
        requireCondition(req.headers["sec-fetch-site"]!=="cross-site", "Cross-site request denied.", 403, "DENIED");
        return await localStudio.serve(req,res,url);
      }
      if (!url.pathname.startsWith("/api/")) return await serveStatic(req,res,root,url.pathname);
      const token = req.headers.cookie?.split(/;\s*/).find(c => c.startsWith(cookieName + "="))?.slice(cookieName.length + 1);
      let session = store.getSession(token);
      if (url.pathname === "/api/session" && req.method === "DELETE") {
        if (session && streams.get(session.id)?.token === token) drop(streams.get(session.id));
        store.revokeSession(token); bearerSessions.delete(token);
        res.setHeader("Set-Cookie",`${cookieName}=; HttpOnly; SameSite=Strict; Path=/api/; Max-Age=0`);
        res.writeHead(204); res.end(); return;
      }
      if (url.pathname === "/api/session" && req.method === "POST") {
        const data = await readBody(req); keysOnly(data,["invite"]);
        const auth = req.headers.authorization;
        if (session?.mode === "anu" && (!authority || !bearerSessions.has(token))) session = null;
        if (session?.mode === "designer" && authority) session = null;
        if (auth || data.invite !== undefined || !session) {
          limit("session",80,60000);
          let mode = "visitor", actor = session && session.mode !== "anu" ? publicActor(session) : null, bearer;
          if (auth) {
            requireCondition(authority && /^Bearer [^\s]{8,8192}$/.test(auth) && data.invite === undefined, "ANU credentials unavailable.", 401, "UNAUTHENTICATED");
            bearer = auth.slice(7);
            actor = await authority.identify(bearer); mode = "anu";
          } else if (data.invite !== undefined) {
            requireCondition(!authority && equalSecret(data.invite, editorInvite), "Invalid design invitation.", 403, "DENIED");
            mode = "designer";
            if (actor && session.mode === "visitor") actor = {...actor, name: `Designer ${actor.id.slice(-4)}`};
          }
          const next = store.issueSession(mode,actor,token);
          if (token) bearerSessions.delete(token);
          if (session && streams.get(session.id)?.token === token) drop(streams.get(session.id));
          session = next.session;
          if (bearer) bearerSessions.set(next.token,{bearer,expires:session.expires});
          res.setHeader("Set-Cookie", `${cookieName}=${next.token}; HttpOnly; SameSite=Strict; Path=/api/; Max-Age=${SESSION_SECONDS}`);
        }
        return json(res,200,{actor:publicActor(session),mode:session.mode,authority:authority ? "anu" : "local",eventPort,...(localStudio?{eventStudio:true,connections:!!localStudio.connections}:{})});
      }
      requireCondition(session && (session.mode !== "anu" || bearerSessions.has(token)), "Open a realm session first.", 401, "UNAUTHENTICATED");
      if (url.pathname === "/api/worlds" && req.method === "GET") {
        const list = [];
        for (const [id,world] of installations) {
          if (world.visibility === "public" || await canEdit(session,id,token)) list.push({id,title:world.title,visibility:world.visibility});
        }
        return json(res,200,{worlds:list});
      }
      if(url.pathname==="/api/walkthrough" && req.method==="POST"){
        requireCondition(walkthrough && installations.get("doltone")?.visibility==="public","Requests unavailable.",404,"UNAVAILABLE");
        requireCondition(req.headers.origin==="http://"+req.headers.host && !req.headers.authorization && !url.search,
          "Use the local form.",403,"DENIED");
        limit("walkthrough:"+session.id,8,60000);
        return json(res,201,await walkthrough(await readBody(req)));
      }
      const match = /^\/api\/worlds\/([a-zA-Z0-9_-]+)(?:\/(events|pose|commands|snapshots|voice|signal|promote|access|fallback\.svg))?$/.exec(url.pathname);
      requireCondition(match, "Resource unavailable.", 404, "NOT_FOUND");
      const [,id,action] = match;
      const world = installations.get(id);
      requireCondition(world, "World unavailable.", 404, "NOT_FOUND");
      // Public movement reads do not call the upstream identity service at frame rate.
      let permissions;
      if (world.visibility === "private" || !action || ["commands","snapshots","promote","access"].includes(action)) permissions = await permission(session,world,token);
      const target = privateDesigns.get(id);
      if (action === "access" && req.method === "GET") return json(res,200,{permissions});
      if (!action && req.method === "GET") return json(res,200,{...store.get(id), permissions, actor:publicActor(session),
        ...(id==="doltone" && walkthrough ? {walkthrough:true} : {}),
        ...(target ? {approval:store.approval(id,target)} : {})});
      if (action === "fallback.svg" && req.method === "GET") {
        const svg = fallbacks.get(target ?? id);
        requireCondition(svg, "Floor plan unavailable.",404,"NOT_FOUND");
        res.writeHead(200,{"Content-Type":"image/svg+xml"}); res.end(svg); return;
      }
      if (action === "events" && req.method === "GET") {
        requireCondition(streams.size < 96 || streams.has(session.id), "Realm is at capacity.", 503, "CAPACITY");
        const prior = streams.get(session.id);
        const pose = prior?.worldId === id ? prior.pose : {position:world.spawn.position,yaw:0};
        if (prior) drop(prior);
        res.writeHead(200,{"Content-Type":"text/event-stream","Connection":"keep-alive","X-Accel-Buffering":"no"});
        res.write("retry: 1200\n\n");
        const peer = {worldId:id,session,token,res,pose,voice:false,private:world.visibility === "private"};
        streams.set(session.id,peer);
        res.on("close",() => drop(peer));
        emit(peer,"world",store.get(id)); await sendPeers(id); return;
      }
      if (action === "pose" && req.method === "POST") {
        limit("pose:" + session.id,32,1000);
        const pose = await readBody(req); keysOnly(pose,["position","yaw"]);
        const p = pose.position;
        requireCondition(Array.isArray(p) && p.length === 3 && p.every(Number.isFinite) && Math.abs(p[1]) <= 100 &&
          insideLot(world,p[0],p[2]) && Number.isFinite(pose.yaw), "Pose outside the lot.");
        const peer = streams.get(session.id);
        requireCondition(peer?.worldId === id && peer.token === token, "Join the lot first.", 409,"JOIN_REQUIRED");
        peer.pose = {position:p,yaw:pose.yaw % (2*Math.PI)};
        await sendPeers(id); res.writeHead(204); res.end(); return;
      }
      if ((action === "voice" || action === "signal") && req.method === "POST") {
        limit(action + ":" + session.id, action === "voice" ? 6 : 60,1000);
        const peer = streams.get(session.id);
        requireCondition(peer?.worldId === id && peer.token === token, "Join the lot first.",409,"JOIN_REQUIRED");
        const data = await readBody(req);
        if (action === "voice") {
          keysOnly(data,["enabled"]);
          requireCondition(typeof data.enabled === "boolean", "Choose a voice setting.");
          peer.voice = data.enabled; await sendPeers(id);
        } else {
          keysOnly(data,["to","description","candidate"]);
          if (peer.private && authority) await audience(id);
          const other = streams.get(data.to);
          requireCondition(streams.get(session.id) === peer && peer.voice && other?.voice && peer !== other && other.worldId === id, "Both members must join voice in this lot.",403,"DENIED");
          requireCondition(Boolean(data.description) !== Boolean(data.candidate), "Send one signalling message.");
          if (data.description) {
            keysOnly(data.description,["type","sdp"]);
            requireCondition(["offer","answer"].includes(data.description.type) && typeof data.description.sdp === "string" && data.description.sdp.length <= 32768, "Invalid session description.");
            emit(other,"signal",{from:session.id,description:data.description});
          } else {
            const candidate = data.candidate;
            keysOnly(candidate,["candidate","sdpMid","sdpMLineIndex","usernameFragment"]);
            requireCondition(typeof candidate.candidate === "string" && candidate.candidate.length <= 2048, "Invalid ICE candidate.");
            requireCondition([candidate.sdpMid,candidate.usernameFragment].every(s => s == null || (typeof s === "string" && s.length <= 256)), "Invalid media identifier.");
            requireCondition(candidate.sdpMLineIndex == null || (Number.isInteger(candidate.sdpMLineIndex) && candidate.sdpMLineIndex >= 0 && candidate.sdpMLineIndex <= 32), "Invalid media line.");
            emit(other,"signal",{from:session.id,candidate});
          }
        }
        res.writeHead(204); res.end(); return;
      }
      if (action === "snapshots" && req.method === "GET") {
        requireCondition(permissions.edit, "Design permission required.", 403,"DENIED");
        return json(res,200,{snapshots:store.listSnapshots(id)});
      }
      if (action === "promote" && req.method === "POST") {
        requireCondition(target && permissions.edit,"Only this lot's designer may approve its walkthrough.",403,"DENIED");
        limit("approve:" + session.id,12,1000);
        const data = await readBody(req);
        const result = store.promote(id,target,session.id,data);
        if (!result.replay) {
          const edition = store.get(target);
          for (const peer of peersIn(target)) emit(peer,"world",edition);
          for (const peer of await audience(id)) emit(peer,"approval",result);
        }
        return json(res,200,result);
      }
      if (action === "commands" && req.method === "POST") {
        requireCondition(permissions.edit, "Design permission required.", 403,"DENIED");
        limit("edit:" + session.id,24,1000);
        const data = await readBody(req);
        const result = store.commit(id,session.id,data);
        if (!result.replay) for (const p of await audience(id)) emit(p,"world",{world:result.world,revision:result.revision});
        return json(res,200,result);
      }
      throw new RealmError(405, "METHOD","Method unavailable.");
    } catch (error) {
      if (res.headersSent || res.destroyed) return;
      if (error instanceof RealmError) return json(res,error.status,{error:error.code,message:error.message,...error.details});
      if (error instanceof URIError) return json(res,400,{error:"INVALID_URL",message:"Malformed URL."});
      json(res,500,{error:"INTERNAL",message:"Realm request could not be completed."});
    }
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  return {
    server,
    async listen() {
      await new Promise((ok,no) => { server.once("error",no); server.listen(port,host,()=>{server.off("error",no); ok();}); });
      cookieName = `presence_realm_${server.address().port}`;
      return `http://${host === "::1" ? "[::1]" : host}:${server.address().port}`;
    },
    async close() {
      if (closed) return;
      closed = true; clearInterval(timer);
      for (const peer of [...streams.values()]) drop(peer);
      await new Promise(ok => { server.close(ok); server.closeAllConnections(); });
      store.close();
      await localStudio?.close();
    },
  };
}
