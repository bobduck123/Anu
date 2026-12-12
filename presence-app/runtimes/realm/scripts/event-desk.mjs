import http from 'node:http';
import {readFile,mkdir,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
const {values}=parseArgs({options:{pilot:{type:'string'},port:{type:'string',default:'4399'},store:{type:'string'},'realm-port':{type:'string',default:'4398'}}});
if(!values.pilot)throw Error('Pass --pilot followed by the built Doltone pilot directory.');
const root=fileURLToPath(new URL('../',import.meta.url)),pilot=path.resolve(values.pilot);
await stat(path.join(pilot,'dist','index.html'));
const {createApp,openStore}=await import(pathToFileURL(path.join(pilot,'server','server.mjs')));
const local=values.store?path.resolve(values.store):path.join(root,'.local','event-desk');await mkdir(local,{recursive:true});
const db=openStore(path.join(local,'events.sqlite'));
const service=createApp({db,mediaDir:path.join(local,'media')});
const pages={'/presence-event':['event-desk.html','text/html'],'/presence-event.js':['event-desk.js','text/javascript'],'/layout.js':['layout.js','text/javascript'],'/photos-desk.js':['photos-desk.js','text/javascript']};
const port=Number(values.port);if(!Number.isInteger(port)||port<1||port>65535)throw Error('Choose a valid port.');
const realmPort=Number(values['realm-port']);if(!Number.isInteger(realmPort)||realmPort<1||realmPort>65535)throw Error('Choose a valid realm port.');
const host='127.0.0.1';
const server=http.createServer(async(req,res)=>{
  if(req.headers.host!==host+':'+port||(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)){res.writeHead(403);res.end();return;}
  const url=new URL(req.url,'http://'+host);
  if(url.pathname==='/realm-origin.js'){
    res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    res.end('export const realmOrigin='+JSON.stringify('http://127.0.0.1:'+realmPort)+';');return;
  }
  if(Object.hasOwn(pages,url.pathname)){
    const [name,type]=pages[url.pathname];res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"});
    res.end(await readFile(path.join(root,'integrations','gigos',name)));return;
  }
  await service(req,res);
});
server.listen(port,host,()=>console.log('Local synthetic GigOS event desk on http://'+host+':'+port+'/presence-event'));
process.once('SIGINT',()=>server.close(()=>db.close()));
