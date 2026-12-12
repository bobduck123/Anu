import {createHash, randomBytes, randomUUID} from "node:crypto";
import {DatabaseSync} from "node:sqlite";
import {applyOperations, keysOnly, RealmError, requireCondition, validId, validSnapshotName, validateSeed} from "./operations.mjs";

export const SESSION_SECONDS = 7 * 24 * 3600;
const digest = value => createHash("sha256").update(value).digest("hex");
const canonical = value => value && typeof value === "object" && !Array.isArray(value)
  ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])]))
  : Array.isArray(value) ? value.map(canonical) : value;

export class RealmStore {
  constructor(databasePath, seeds, seedDigests, privateDesigns = new Map()) {
    requireCondition(Array.isArray(seeds) && seeds.length > 0, "At least one seed world is required.");
    const ids = new Set();
    for (const seed of seeds) {
      validateSeed(seed);
      requireCondition(!ids.has(seed.id), "Duplicate seed world.");
      ids.add(seed.id);
    }
    this.ids = [...ids];
    this.db = new DatabaseSync(databasePath);
    const version = this.db.prepare("PRAGMA user_version").get().user_version;
    if (version > 1) { this.db.close(); throw new Error("A newer runtime owns this database."); }
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS worlds(id TEXT PRIMARY KEY, revision INTEGER NOT NULL, cursor INTEGER NOT NULL, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS installations(world TEXT PRIMARY KEY REFERENCES worlds(id), digest TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS history(world TEXT NOT NULL REFERENCES worlds(id), sequence INTEGER NOT NULL, actor TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(world, sequence));
      CREATE TABLE IF NOT EXISTS snapshots(world TEXT NOT NULL REFERENCES worlds(id), name TEXT NOT NULL, revision INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(world, name));
      CREATE TABLE IF NOT EXISTS receipts(world TEXT NOT NULL REFERENCES worlds(id), actor TEXT NOT NULL, request TEXT NOT NULL, digest TEXT NOT NULL, revision INTEGER NOT NULL, PRIMARY KEY(world,actor,request));
      CREATE TABLE IF NOT EXISTS approvals(draft TEXT NOT NULL REFERENCES worlds(id), target TEXT NOT NULL REFERENCES worlds(id), actor TEXT NOT NULL, request TEXT NOT NULL, digest TEXT NOT NULL, action TEXT NOT NULL, draft_revision INTEGER NOT NULL, public_revision INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(draft,actor,request));
      CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, id TEXT NOT NULL, name TEXT NOT NULL, mode TEXT NOT NULL, expires INTEGER NOT NULL);
      PRAGMA user_version=1;`);
    try { this.initialize(seeds,seedDigests,privateDesigns); }
    catch (error) { this.db.close(); throw error; }
  }
  initialize(seeds,seedDigests,privateDesigns) {
    this.transaction(() => {
      for (const seed of seeds) {
        const base = privateDesigns.get(seed.id);
        const initial = base ? visibleScene(seed,this.get(base).world) : seed;
        const data = JSON.stringify(initial);
        const inserted = this.run("INSERT OR IGNORE INTO worlds VALUES(?,1,1,?)", seed.id, data).changes;
        if (inserted) this.run("INSERT INTO history VALUES(?,1,'seed',?)", seed.id, data);
        else validateSeed(this.get(seed.id).world);
        if (seedDigests) {
          const expected = seedDigests.get(seed.id);
          requireCondition(typeof expected === "string" && /^[a-f0-9]{64}$/.test(expected), "Missing verified manifest.");
          const existing = this.one("SELECT digest FROM installations WHERE world=?",seed.id);
          if (existing) requireCondition(existing.digest === expected, "The installed seed changed. Migrate the stored world or use a separate database.");
          else {
            // Adopt pre-manifest local databases only if their original seed is still present and matches.
            const origin = this.one("SELECT data FROM history WHERE world=? AND sequence=1",seed.id);
            requireCondition((inserted && base) || (origin && JSON.stringify(canonical(JSON.parse(origin.data))) === JSON.stringify(canonical(seed))),
              "Original seed of existing database cannot be verified. Use an explicit migration or a separate database.");
            this.run("INSERT INTO installations VALUES(?,?)",seed.id,expected);
          }
        }
      }
      this.run("DELETE FROM sessions WHERE expires<=?", Date.now());
    });
  }
  run(sql, ...values) { return this.db.prepare(sql).run(...values); }
  one(sql, ...values) { return this.db.prepare(sql).get(...values); }
  all(sql, ...values) { return this.db.prepare(sql).all(...values); }
  transaction(fn) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (error) { this.db.exec("ROLLBACK"); throw error; }
  }
  get(id) {
    const row = this.one("SELECT revision,data FROM worlds WHERE id=?", id);
    requireCondition(row && this.ids.includes(id), "World unavailable.", 404, "NOT_FOUND");
    return {world: JSON.parse(row.data), revision: row.revision};
  }
  getSession(token) {
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
    return this.one("SELECT id,name,mode,expires FROM sessions WHERE hash=? AND expires>?", digest(token), Date.now());
  }
  revokeSession(token) {
    if (token) this.run("DELETE FROM sessions WHERE hash=?", digest(token));
  }
  issueSession(mode, actor, oldToken) {
    const token = randomBytes(32).toString("hex");
    const id = actor?.id ?? randomUUID();
    const name = actor?.name ?? `${mode === "designer" ? "Designer" : "Visitor"} ${id.slice(-4)}`;
    const session = {id, name, mode, expires: Date.now() + SESSION_SECONDS * 1000};
    this.transaction(() => {
      this.revokeSession(oldToken);
      this.run("INSERT INTO sessions VALUES(?,?,?,?,?)", digest(token), id, name, mode, session.expires);
    });
    return {token, session};
  }
  listSnapshots(id) { return this.all("SELECT name,revision FROM snapshots WHERE world=? ORDER BY revision DESC", id); }
  approval(draft,target) {
    const latest = this.one("SELECT action,public_revision FROM approvals WHERE draft=? ORDER BY public_revision DESC LIMIT 1",draft);
    const revision = this.one("SELECT revision FROM worlds WHERE id=?",target).revision;
    return {targetId:target,publicRevision:revision,canRevert:latest?.action === "approve" && latest.public_revision === revision};
  }
  promote(draft,target,actor,request) {
    keysOnly(request,["action","expectedRevision","expectedPublicRevision","requestId"]);
    requireCondition(validId(request.requestId) && ["approve","revert"].includes(request.action)
      && [request.expectedRevision,request.expectedPublicRevision].every(r=>Number.isSafeInteger(r)&&r>0), "Expected both revisions and an approval action.");
    const hash = digest(JSON.stringify(canonical(request)));
    return this.transaction(()=>{
      const source = this.get(draft), current = this.get(target);
      requireCondition(source.world.sourceLotId === target && source.world.visibility === "private" && current.world.visibility === "public"
        && source.world.ownerTenantId === current.world.ownerTenantId && source.world.realmId === current.world.realmId,
        "Lot installation mismatch.",403,"DENIED");
      const prior = this.one("SELECT digest,public_revision FROM approvals WHERE draft=? AND actor=? AND request=?",draft,actor,request.requestId);
      if (prior) {
        requireCondition(hash === prior.digest,"Request ID already identifies another approval.",409,"REQUEST_CONFLICT");
        return {...this.approval(draft,target),revision:source.revision,appliedRevision:prior.public_revision,replay:true};
      }
      requireCondition(source.revision === request.expectedRevision && current.revision === request.expectedPublicRevision,
        "The design or walkthrough changed. Review both revisions again.",409,"VERSION_CONFLICT");
      const cursor = this.one("SELECT cursor FROM worlds WHERE id=?",target).cursor;
      let world;
      if (request.action === "revert") {
        requireCondition(this.approval(draft,target).canRevert,"There is no current approval to revert.",409,"HISTORY_LIMIT");
        const previous = this.one("SELECT data FROM history WHERE world=? AND sequence=?",target,cursor-1);
        requireCondition(previous,"Previous walkthrough unavailable.",409,"HISTORY_LIMIT");
        world = JSON.parse(previous.data);
      } else {
        world = visibleScene(current.world,source.world);
        requireCondition(JSON.stringify(world) !== JSON.stringify(current.world),"The walkthrough already shows this design.",409,"NO_CHANGE");
      }
      const data = JSON.stringify(world), revision = current.revision + 1;
      this.run("DELETE FROM history WHERE world=? AND sequence>?",target,cursor);
      this.run("INSERT INTO history VALUES(?,?,?,?)",target,cursor+1,actor,data);
      this.run("UPDATE worlds SET data=?,revision=?,cursor=? WHERE id=?",data,revision,cursor+1,target);
      this.run("DELETE FROM history WHERE world=? AND sequence<?",target,cursor+1-48);
      this.run("INSERT INTO approvals VALUES(?,?,?,?,?,?,?,?,?)",draft,target,actor,request.requestId,hash,request.action,source.revision,revision,Date.now());
      return {...this.approval(draft,target),revision:source.revision,appliedRevision:revision};
    });
  }
  commit(id, actor, request) {
    keysOnly(request, ["requestId", "expectedRevision", "operations"]);
    requireCondition(validId(request.requestId) && Number.isSafeInteger(request.expectedRevision) && request.expectedRevision >= 1, "Request ID and revision are required.");
    const ops = request.operations;
    requireCondition(Array.isArray(ops) && ops.length >= 1 && ops.length <= 256, "Expected between 1 and 256 operations.");
    const requestDigest = digest(JSON.stringify(canonical(request)));
    return this.transaction(() => {
      const current = this.get(id);
      const seen = this.one("SELECT digest, revision FROM receipts WHERE world=? AND actor=? AND request=?", id, actor, request.requestId);
      if (seen) {
        requireCondition(seen.digest === requestDigest, "This request ID already identifies a different edit.", 409, "REQUEST_CONFLICT");
        return {...current, replay: true, appliedRevision: seen.revision};
      }
      if (current.revision !== request.expectedRevision) throw new RealmError(409, "VERSION_CONFLICT", "The world has changed. Review its latest revision.", {revision: current.revision});
      const revision = current.revision + 1;
      let cursor = this.one("SELECT cursor FROM worlds WHERE id=?", id).cursor;
      let world = current.world;
      const op = ops[0];
      if (ops.length === 1 && ["undo","redo"].includes(op?.type)) {
        keysOnly(op, ["type"]);
        const isUndo = op.type === "undo";
        const next = this.one("SELECT data,actor FROM history WHERE world=? AND sequence=?", id, cursor + (isUndo ? -1 : 1));
        requireCondition(next, `Nothing to ${op.type}.`, 409, "HISTORY_LIMIT");
        const owner = isUndo ? this.one("SELECT actor FROM history WHERE world=? AND sequence=?", id, cursor).actor : next.actor;
        requireCondition(owner === actor, "This edit belongs to another designer.", 409, "HISTORY_OWNER");
        world = JSON.parse(next.data);
        cursor += isUndo ? -1 : 1;
      } else if (ops.length === 1 && op?.type === "snapshot") {
        keysOnly(op, ["type","name"]);
        requireCondition(validSnapshotName(op.name), "Invalid snapshot name.");
        requireCondition(!this.one("SELECT 1 FROM snapshots WHERE world=? AND name=?", id, op.name), "A saved design already has this name.", 409, "NAME_TAKEN");
        requireCondition(this.one("SELECT count(*) AS n FROM snapshots WHERE world=?", id).n < 64, "Snapshot capacity reached.");
        this.run("INSERT INTO snapshots VALUES(?,?,?,?)", id, op.name, current.revision, JSON.stringify(world));
      } else {
        if (ops.length === 1 && op?.type === "restore") {
          keysOnly(op, ["type","name"]);
          requireCondition(validSnapshotName(op.name), "Invalid snapshot name.");
          const saved = this.one("SELECT data FROM snapshots WHERE world=? AND name=?", id, op.name);
          requireCondition(saved, "Snapshot unavailable.", 404, "NOT_FOUND");
          world = JSON.parse(saved.data);
        } else world = applyOperations(world, ops);
        this.run("DELETE FROM history WHERE world=? AND sequence>?", id, cursor);
        cursor++;
        this.run("INSERT INTO history VALUES(?,?,?,?)", id, cursor, actor, JSON.stringify(world));
        this.run("DELETE FROM history WHERE world=? AND sequence<?", id, cursor - 48);
      }
      this.run("UPDATE worlds SET data=?,cursor=?,revision=? WHERE id=?", JSON.stringify(world), cursor, revision, id);
      this.run("INSERT INTO receipts VALUES(?,?,?,?,?)", id, actor, request.requestId, requestDigest, revision);
      return {world, revision, appliedRevision: revision};
    });
  }
  close() { this.db.close(); }
}

// Approval copies the two validated spatial configuration fields. Identifiers, ownership,
// access settings, source bindings and private workflow metadata belong to the installation.
function visibleScene(target,source) {
  return {...target,environment:source.environment,entities:source.entities};
}
