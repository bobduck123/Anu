import * as THREE from "three";
import {defaultFavourites, jacketURL} from "./records.js";

// Measured from the optically inset front of each 12-inch jacket. Lower
// edges sit on the timber: two in the stands on the credenza lid (.933) and
// one facing out in the upper right bay (.545), clear of its walnut divider.
const slots = [
  {x:3.13, floor:.933, z:-1.31, yaw:.07, lean:-.13, gauge:.004},
  {x:3.08, floor:.933, z:-.985, yaw:-.105, lean:-.09, gauge:.0065},
  {x:2.965, floor:.545, z:-.322, yaw:.025, lean:-.07, gauge:.0035},
];
const side = .313;

function sleeveLabel(record) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#b4a086"; ctx.fillRect(0,0,256,256);
  ctx.fillStyle = "#dfd9bd"; ctx.fillRect(24,28,208,66);
  ctx.fillStyle = "#3b3a33"; ctx.font = "bold 17px monospace";
  ctx.fillText(record.title,32,54,192);
  ctx.font = "13px monospace"; ctx.fillText(record.artist,32,77,192);
  ctx.fillStyle = "#51473d"; ctx.font = "10px monospace"; ctx.fillText("REFERENCE SLEEVE",29,225);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function markEnvelope(group, geometries, materials, textures) {
  // The kraft envelope rests on the horizontal stack. Keep the stamped
  // envelope and the tucked receipt independent of the three actual covers.
  const top = new THREE.Group();
  top.position.set(3.072,.9675,-.54);
  top.rotation.y = .098;
  group.add(top);
  function printed(width,height,paint) {
    const canvas = document.createElement("canvas");
    canvas.width=width; canvas.height=height;
    paint(canvas.getContext("2d"));
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    map.anisotropy=4;
    textures.add(map);
    return map;
  }
  const ink = printed(512,412,ctx => {
    ctx.strokeStyle="#6451388a"; ctx.lineWidth=1.3;
    for (const y of [85,129,173]) {ctx.beginPath(); ctx.moveTo(255,y);ctx.lineTo(481,y);ctx.stroke();}
    ctx.fillStyle="#4e453b";ctx.font="18px monospace";ctx.fillText("SIDE  B",259,74);
    ctx.save(); ctx.translate(288,121); ctx.rotate(-.037); ctx.font="italic 23px Georgia";ctx.fillText("cue  3’18”",0,0);ctx.restore();
    ctx.fillStyle="#69543b";ctx.font="12px monospace";ctx.fillText("33⅓   /   DUB",262,163);
    ctx.strokeStyle="#87725477";ctx.beginPath();ctx.moveTo(4,400);ctx.lineTo(95,303);ctx.lineTo(413,303);ctx.lineTo(507,400);ctx.stroke();
  });
  const written = new THREE.MeshStandardMaterial({map:ink, transparent:true, roughness:.97, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1});
  const rectangle = new THREE.PlaneGeometry(.282,.242);
  const envelope = new THREE.Mesh(rectangle,written);
  envelope.rotation.order="YXZ"; envelope.rotation.set(-Math.PI/2,-Math.PI/2,0);
  envelope.receiveShadow=true; top.add(envelope);
  geometries.add(rectangle); materials.add(written);

  const slip = printed(192,384,ctx => {
    const age=ctx.createLinearGradient(0,0,192,384);
    age.addColorStop(0,"#b9aa87"); age.addColorStop(.32,"#e1d9be"); age.addColorStop(.75,"#dad1b6"); age.addColorStop(1,"#bfb498");
    ctx.fillStyle=age;ctx.fillRect(0,0,192,384);
    ctx.fillStyle="#403d33";ctx.font="bold 19px monospace";ctx.fillText("SECOND HAND",16,38);
    ctx.font="bold 28px monospace";ctx.fillText("S O U N D",17,65);
    ctx.font="13px monospace";
    ["KING STREET", "17 SEP 2016  15:43", "-------------------", "USED LP       12.00", "USED 12        8.00", "", "TOTAL         20.00", "CASH          20.00", "-------------------"].forEach((line,i)=>ctx.fillText(line,15,97+19*i));
    ctx.strokeStyle="#748386"; ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(123,267);ctx.quadraticCurveTo(129,291,145,258);ctx.stroke();
    ctx.fillStyle="#514c42";
    for(let x=27,i=0;x<164;i++){const w=1+(i*13%5);ctx.fillRect(x,310,w,21);x+=w+1+(i%3);}
    ctx.font="9px monospace";ctx.fillText("006713   /   25",36,345);
  });
  const paper = new THREE.MeshStandardMaterial({map:slip, roughness:.96, side:THREE.DoubleSide});
  const sheet = new THREE.PlaneGeometry(.071,.141,20,10);
  const verts=sheet.attributes.position;
  for(let i=0;i<verts.count;i++) {
    const x=verts.getX(i), y=verts.getY(i);
    const lift=.00035+.0016*((y+.0705)/.141)**3 + .0029*Math.exp(-((y-.020)**2)/.000032);
    verts.setXYZ(i,x,y+(y<-.069 && i%2 ? .0015 : 0),lift+.0007*(x/.0355)**2);
  }
  sheet.computeVertexNormals();
  const receipt = new THREE.Mesh(sheet,paper);
  receipt.position.set(-.032,.00065,-.035);
  receipt.rotation.order="YXZ"; receipt.rotation.set(-Math.PI/2,-Math.PI/2+.23,0);
  receipt.castShadow=receipt.receiveShadow=true; top.add(receipt);
  geometries.add(sheet);materials.add(paper);
}

export function mountRecordJackets(stage, favourites = defaultFavourites, draw, artistSlug) {
  const group = new THREE.Group();
  group.name = "Artist favourites";
  const geometries = new Set(), materials = new Set(), textures = new Set();
  const loader = new THREE.TextureLoader();
  const fronts = [];
  let disposed = false;
  const paper = new THREE.MeshStandardMaterial({color:0xb0a18a, roughness:.91});
  const seam = new THREE.MeshStandardMaterial({color:0x483f32, roughness:.93});
  materials.add(paper); materials.add(seam);
  stage.add(group);
  markEnvelope(group,geometries,materials,textures);
  const requests = favourites.slice(0,3).map((record, i) => {
    const slot = slots[i];
    const jacket = new THREE.Group();
    jacket.name = record.artist + " — " + record.title;
    jacket.rotation.order = "YXZ";
    jacket.rotation.set(slot.lean, -Math.PI/2 + slot.yaw, 0);
    jacket.position.set(slot.x, slot.floor + side/2*Math.cos(slot.lean) + slot.gauge/2*Math.abs(Math.sin(slot.lean)), slot.z);
    group.add(jacket);
    const board = new THREE.BoxGeometry(side, side, slot.gauge);
    const front = new THREE.PlaneGeometry(side*.998,side*.998);
    const opening = new THREE.BoxGeometry(.0009,side*.956,slot.gauge*.44);
    for (const geo of [board, front, opening]) geometries.add(geo);
    const body = new THREE.Mesh(board,paper);
    body.castShadow = body.receiveShadow = true;
    jacket.add(body);
    const fold = new THREE.Mesh(opening,seam);
    fold.position.x = side/2;
    jacket.add(fold);
    const paperLabel = sleeveLabel(record);
    textures.add(paperLabel);
    const surface = new THREE.MeshStandardMaterial({color:0xffffff, roughness:.81, map:paperLabel});
    materials.add(surface);
    const face = new THREE.Mesh(front,surface);
    face.position.z = slot.gauge/2+.00018;
    face.receiveShadow = true;
    jacket.add(face);
    fronts.push(face);
    let url = jacketURL(record, artistSlug);
    if (!url) return;
    if (url.endsWith(".webp") && matchMedia("(max-width: 680px)").matches) url = url.replace(/\.webp$/, "-256.webp");
    return loader.loadAsync(url).then(texture => {
      if (disposed) { texture.dispose(); return; }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      // A scan sometimes includes a thin margin or a non-square sleeve.
      // Keep its native aspect on a square cardboard backing.
      const aspect = texture.image.width / texture.image.height;
      if (aspect > 1) face.scale.y = 1/aspect;
      if (aspect < 1) face.scale.x = aspect;
      surface.map = texture;
      surface.needsUpdate = true;
      textures.add(texture);
      textures.delete(paperLabel);
      paperLabel.dispose();
      draw();
    }).catch(() => { if (!disposed) draw(); });
  });
  return {
    ready: Promise.all(requests),
    pick(camera, canvas, x, y) {
      if (disposed || !fronts.length) return -1;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return -1;
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((x-rect.left)/rect.width*2-1, 1-(y-rect.top)/rect.height*2),camera);
      ray.far = 3;
      const hit = ray.intersectObjects(fronts, false)[0];
      if (!hit) return -1;
      // Walking and drag-look can put the cabinet between the listener and
      // these faces. A jacket can only open through a visible front.
      ray.far = Math.max(0, hit.distance-.003);
      if (ray.intersectObject(stage, true).some(result => result.object.visible && result.object.material?.opacity !== 0)) return -1;
      return fronts.indexOf(hit.object);
    },
    dispose() {
      disposed = true;
      stage.remove(group);
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      for (const texture of textures) texture.dispose();
    },
  };
}
