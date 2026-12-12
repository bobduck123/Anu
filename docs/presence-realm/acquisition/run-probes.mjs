import { createRequire } from "node:module";
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import rapier from "@dimforge/rapier3d-compat";
import { Document, NodeIO } from "@gltf-transform/core";
import { weld, dedup, prune } from "@gltf-transform/functions";

const root = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { build } = require("C:/Dev/gig-os-doltone/node_modules/esbuild");
const { chromium } = require("C:/Dev/presence-sydney-rail/presence-app/node_modules/playwright");
const out = path.join(root,"demos");
await mkdir(out,{recursive:true});
const result = {};
await rapier.init();
const world = new rapier.World({x:0,y:-9.81,z:0});
world.createCollider(rapier.ColliderDesc.cuboid(3,.05,3));
const body = world.createRigidBody(rapier.RigidBodyDesc.dynamic().setTranslation(0,4,0));
world.createCollider(rapier.ColliderDesc.ball(.5),body);
for(let i=0;i<240;i++) world.step();
assert(Math.abs(body.translation().y-.55)<.05);
result.rapier={steps:240, initialY:4,restingY:body.translation().y};
world.free();
const doc = new Document();
const buffer = doc.createBuffer();
const coords = [-1,0,-1, 1,0,-1, 1,0,1, -1,0,-1, 1,0,1, -1,0,1];
const position=doc.createAccessor().setType("VEC3").setArray(new Float32Array(coords)).setBuffer(buffer);
const primitive=doc.createPrimitive().setAttribute("POSITION",position);
doc.createScene().addChild(doc.createNode().setMesh(doc.createMesh().addPrimitive(primitive)));
await doc.transform(weld(),dedup(),prune());
const io = new NodeIO();
const bytes = await io.writeBinary(doc);
const back = await io.readBinary(bytes);
const saved = back.getRoot().listMeshes()[0].listPrimitives()[0];
result.gltf={verticesBefore:6, verticesAfter:saved.getAttribute("POSITION").getCount(),indices:saved.getIndices().getCount(),glbBytes:bytes.length};
assert.equal(result.gltf.verticesAfter,4);
const testServer=createServer(async(req,res)=>{
  const basename=req.url.slice(1);
  if(!["shape.js","tracer.js","shape.html","tracer.html"].includes(basename)){res.writeHead(404).end();return;}
  if(basename.endsWith(".html")){
    res.setHeader("content-type","text/html");
    res.end('<!doctype html><meta charset=utf-8><body style="margin:0"><script type=module src="/'+basename.replace("html","js")+'"></script>');
  } else {
    res.setHeader("content-type","application/javascript");
    res.end(await readFile(path.join(out,basename)));
  }
});
await new Promise(resolve=>testServer.listen(0,"127.0.0.1",resolve));
let browser;
try {
  browser=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  for(const [name,entry] of Object.entries({
    shape:"C:/Dev/reference/presence-realm-20261212/gkjohnson--three-mesh-bvh/example/shapecast.js",
    tracer:path.join(root,"probe.js")
  })){
    const errors=[];
    const page=await browser.newPage({viewport:{width:480,height:360}});
    page.on("pageerror",e=>errors.push(String(e)));
    page.on("console",e=>{if(e.type()==="error")errors.push(e.text())});
    try{
      await build({entryPoints:[entry],bundle:true,format:"esm",nodePaths:[path.join(root,"node_modules")],
        alias:{"three-mesh-bvh":path.join(root,"node_modules/three-mesh-bvh/src/index.js")},
        outfile:path.join(out,name+".js"),logLevel:"silent"});
      await page.goto("http://127.0.0.1:"+testServer.address().port+"/"+name+".html");
      if(name==="shape"){
        await page.getByText("displayBVH",{exact:true}).click();
        await page.getByRole("combobox",{name:"shape"}).selectOption({label:"box"});
        await page.waitForFunction(()=>Array.from(document.querySelectorAll("select")).some(el=>el.selectedOptions[0].textContent==="box"));
      }else{
        await page.waitForFunction(()=>window.sampleCount>=4,undefined,{timeout:60000});
      }
      await page.screenshot({path:path.join(out,name+".png")});
      result[name]={passed:!errors.length,errors,canvas:await page.locator("canvas").count(),samples:await page.evaluate(()=>window.sampleCount??null)};
    }catch(error){result[name]={passed:false,errors:[String(error),...errors]};}
    finally{await page.close();}
  }
}finally{
  await browser?.close();
  testServer.close();
  await writeFile(path.join(out,"results.json"),JSON.stringify(result,null,2));
}
console.log(JSON.stringify(result,null,2));
