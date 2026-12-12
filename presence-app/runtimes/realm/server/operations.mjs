import {validLight} from '../shared/light.js';
import {variantsFor} from '../shared/variants.js';
// The renderer and product adapters consume data. Only these commands can change it.
export class RealmError extends Error {
  constructor(status, code, message, details = {}) {
    super(message);
    Object.assign(this, {status, code, details});
  }
}

export function requireCondition(ok, message, status = 422, code = "INVALID") {
  if (!ok) throw new RealmError(status, code, message);
}

export function keysOnly(value, allowed) {
  requireCondition(value && typeof value === "object" && !Array.isArray(value), "Expected a JSON object.");
  requireCondition(Object.keys(value).every(key => allowed.includes(key)), "Unexpected property.");
}

const ids = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/;
const kinds = new Set("wall floor ceiling door window table chair lamp light stage artwork cabinet deck bench screen portal fixture prop".split(" "));
const materials = new Set("linen marble wood brass plaster fabric glass black".split(" "));
const behaviors = new Set("none seat switch door media art inventory portal".split(" "));
const frame = new Set(["floor", "ceiling", "light"]);
const fits = (v, low, high) => Number.isFinite(v) && v >= low && v <= high;
const vector = (v, low, high) => Array.isArray(v) && v.length === 3 && v.every(n => fits(n, low, high));
const boundedText = (v, limit) => typeof v === "string" && v.trim().length > 0 && v.length <= limit && !/[\x00-\x1f]/.test(v);
export const validId = v => typeof v === "string" && ids.test(v);
export const validSnapshotName = v => boundedText(v, 64);
export function validateSeed(world) {
  requireCondition(world?.schemaVersion === 1 && validId(world.id) && validId(world.realmId), "Unsupported world version or ID.");
  requireCondition(world.units === "m" && ["private", "public"].includes(world.visibility), "Invalid units or visibility.");
  const b = world.bounds;
  requireCondition(Array.isArray(b) && b.length === 4 && b.every(Number.isFinite) && b[0] < b[1] && b[2] < b[3], "Invalid world bounds.");
  requireCondition(Array.isArray(world.entities) && world.entities.length <= 2500, "World entity limit exceeded.");
  const seen = new Set();
  for (const entity of world.entities) {
    requireCondition(validId(entity.id) && !seen.has(entity.id), "Invalid or duplicate entity ID.");
    seen.add(entity.id);
    requireCondition(vector(entity.position, -1e4, 1e4) && vector(entity.size, 0.001, 1e4) && Number.isFinite(entity.rotation), "Invalid seed transform.");
  }
  return world;
}

function footprint(entity) {
  const angle = entity.rotation;
  const u = [Math.cos(angle), -Math.sin(angle)], v = [-u[1], u[0]];
  return {x: entity.position[0], z: entity.position[2], u, v, w: entity.size[0] / 2, d: entity.size[2] / 2};
}
function radius(box, axis) {
  return box.w * Math.abs(box.u[0] * axis[0] + box.u[1] * axis[1])
    + box.d * Math.abs(box.v[0] * axis[0] + box.v[1] * axis[1]);
}
function overlapDepth(a, b) {
  if (!a.solid || !b.solid || frame.has(a.kind) || frame.has(b.kind)) return 0;
  if (a.position[1] + a.size[1] <= b.position[1] + .015 || b.position[1] + b.size[1] <= a.position[1] + .015) return 0;
  const p = footprint(a), q = footprint(b);
  const dx = p.x - q.x, dz = p.z - q.z;
  return Math.min(...[p.u, p.v, q.u, q.v].map(axis =>
    radius(p,axis) + radius(q,axis) - Math.abs(dx * axis[0] + dz * axis[1])));
}
function insidePolygon(x, z, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, az] = polygon[i], [bx, bz] = polygon[j];
    const cross = (x - ax) * (bz - az) - (z - az) * (bx - ax);
    if (Math.abs(cross) < 1e-5 && x >= Math.min(ax, bx) - 1e-5 && x <= Math.max(ax, bx) + 1e-5 &&
        z >= Math.min(az, bz) - 1e-5 && z <= Math.max(az, bz) + 1e-5) return true;
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}
export function insideLot(world, x, z) {
  const [minX, maxX, minZ, maxZ] = world.bounds;
  if (!fits(x, minX - .00001, maxX + .00001) || !fits(z, minZ - .00001, maxZ + .00001)) return false;
  return !Array.isArray(world.footprint) || insidePolygon(x, z, world.footprint);
}
function checkPlacement(world, previous, changed) {
  const before = new Map(previous.entities.map(e => [e.id, e]));
  for (const entity of world.entities) {
    if (!changed.has(entity.id)) continue;
    const box = footprint(entity);
    const corners = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([ix,iz])=>[
      box.x+ix*box.w*box.u[0]+iz*box.d*box.v[0],box.z+ix*box.w*box.u[1]+iz*box.d*box.v[1]]);
    requireCondition(corners.every(([x,z])=>insideLot(world,x,z)), "Placement crosses the lot boundary.",422,"BOUNDS");
    if (world.footprint) {
      // A concave corner can lie inside a rectangular object even when all four corners fit.
      const crossing = corners.some((p,i)=>world.footprint.some((q,j)=>
        crosses(p,corners[(i+1)%4],q,world.footprint[(j+1)%world.footprint.length])));
      requireCondition(!crossing,"Placement crosses the lot boundary.",422,"BOUNDS");
    }
    for (const other of world.entities) {
      if (other.id === entity.id) continue;
      const depth = overlapDepth(entity,other);
      if (depth <= .015) continue;
      const oldEntity = before.get(entity.id), oldOther = before.get(other.id);
      if (oldEntity && oldOther && depth <= overlapDepth(oldEntity,oldOther)+.001) continue;
      throw new RealmError(422, "COLLISION", `Placement overlaps ${other.label || other.id}.`);
    }
  }
}
function crosses(a,b,c,d) {
  const side = (p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
  return side(a,b,c)*side(a,b,d) < -1e-10 && side(c,d,a)*side(c,d,b) < -1e-10;
}
const fields = {
  move: ["position"], rotate: ["rotation"], resize: ["size"], material: ["material"], group: ["group"],
  remove: [], interact: [], lighting:['light'], style:['variant'],
};
function validateField(name, value) {
  switch (name) {
    case "position": return vector(value, -1e4, 1e4) && fits(value[1], -2, 60);
    case "size": return vector(value, .01, 250);
    case "rotation": return fits(value, -Math.PI * 100, Math.PI * 100);
    case "material": return materials.has(value);
    case "light": return validLight(value);
    case "variant": return typeof value==='string' && value.length<=40;
    case "group": return value === null || validId(value);
    default: return false;
  }
}
function newEntity(e, world) {
  keysOnly(e, ["id","label","kind","position","rotation","size","material","editable","solid","behavior","active","group","asset","light","variant"]);
  requireCondition(validId(e.id) && !world.entities.some(other => other.id === e.id), "Choose an unused entity ID.");
  requireCondition(boundedText(e.label, 100) && kinds.has(e.kind), "Invalid entity kind or label.");
  for (const field of ["position", "rotation", "size", "material"]) requireCondition(validateField(field, e[field]), `Invalid ${field}.`);
  requireCondition(e.editable === true && typeof e.solid === "boolean" && behaviors.has(e.behavior) && typeof e.active === "boolean", "Invalid entity controls.");
  if ("group" in e) requireCondition(validateField("group", e.group), "Invalid group.");
  if ("light" in e) requireCondition(e.behavior==="switch" && validLight(e.light),"Invalid fixture configuration.");
  if ("variant" in e) requireCondition(variantsFor(world,e).includes(e.variant),"Unsupported object style.");
  // Catalog assets are trusted, world-local identifiers. User input cannot select a resource URL.
  if (e.asset !== undefined) requireCondition(typeof e.asset === "string" && world.entities.some(other => other.kind === e.kind && other.asset === e.asset), "Unknown asset.");
  requireCondition(world.entities.length < 2500, "World entity limit reached.");
  return structuredClone(e);
}
function setEnvironment(world, patch) {
  keysOnly(patch, ["preset", "intensity", "fixture", "diffusion"]);
  requireCondition(Object.keys(patch).length > 0, "Choose an environment change.");
  if ("preset" in patch) requireCondition(["day", "dusk", "night"].includes(patch.preset), "Invalid lighting preset.");
  for (const k of ["intensity", "fixture", "diffusion"]) {
    if (k in patch) requireCondition(fits(patch[k], 0, k === "diffusion" ? 1 : 4), "Invalid lighting parameter.");
  }
  Object.assign(world.environment, patch);
}
export function applyOperations(previous, operations) {
  const world = structuredClone(previous);
  const moved = new Set();
  for (const op of operations) {
    requireCondition(op && typeof op.type === "string", "Missing operation.");
    if (op.type === "environment") {
      keysOnly(op, ["type","patch"]);
      setEnvironment(world, op.patch);
    } else if (op.type === "add") {
      keysOnly(op, ["type","entity"]);
      const entity = newEntity(op.entity, world);
      world.entities.push(entity);
      moved.add(entity.id);
    } else {
      requireCondition(Object.hasOwn(fields, op.type), "Unsupported operation.");
      const expected = fields[op.type];
      keysOnly(op, ["type","id", ...expected]);
      const i = world.entities.findIndex(e => e.id === op.id);
      requireCondition(i !== -1, "Entity no longer exists.", 404, "NOT_FOUND");
      const entity = world.entities[i];
      if (op.type === "interact") {
        requireCondition(["switch","door","media","inventory","art"].includes(entity.behavior), "This interaction is local to the visitor.");
        entity.active = !entity.active;
      } else {
        const fixtureEdit=op.type==="lighting" && entity.behavior==="switch";
        requireCondition(op.type!=="lighting" || fixtureEdit, "Choose a lighting fixture.");
        requireCondition(entity.editable === true || fixtureEdit, "This entity is fixed.", 403, "DENIED");
        if(op.type==='style')requireCondition(variantsFor(world,entity).includes(op.variant),"Unsupported object style.");
        if(fixtureEdit && entity.asset?.startsWith("gigos:chandelier-"))requireCondition(op.light?.type==="point","House chandeliers have a point emitter.");
        if (op.type === "remove") world.entities.splice(i, 1);
        for (const k of expected) {
          requireCondition(validateField(k, op[k]), `Invalid ${k}.`);
          entity[k] = op[k];
        }
        if (["move","rotate","resize"].includes(op.type)) moved.add(op.id);
      }
    }
  }
  checkPlacement(world, previous, moved);
  return world;
}
