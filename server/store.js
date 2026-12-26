import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { config } from './config.js';

const field = s => {
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(s)) throw new Error('Invalid field');
  return s;
};
function localStore() {
  mkdirSync(config.dataDir, { recursive: true });
  const db = new DatabaseSync(join(config.dataDir, 'arcade.sqlite'));
  db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS docs (collection TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(collection,id));');
  for (const f of ['status','category','createdAt','playCount','uid','gameId','username','featured','score']) {
    db.exec("CREATE INDEX IF NOT EXISTS idx_" + f + " ON docs(collection, json_extract(data,'$." + f + "'))");
  }
  const api = {
    async get(c,id) { const row = db.prepare('SELECT data FROM docs WHERE collection=? AND id=?').get(c,id); return row ? { ...JSON.parse(row.data), id } : null; },
    async set(c,id,data) { db.prepare('INSERT INTO docs(collection,id,data) VALUES(?,?,?) ON CONFLICT(collection,id) DO UPDATE SET data=excluded.data').run(c,id,JSON.stringify(data)); },
    async del(c,id) { db.prepare('DELETE FROM docs WHERE collection=? AND id=?').run(c,id); },
    async count(c,filters=[]) {
      let sql='SELECT count(*) AS n FROM docs WHERE collection=?'; const args=[c];
      for(const [key,op,value] of filters) {
        const f=field(key);
        if(op==='array-contains') sql+=" AND EXISTS(SELECT 1 FROM json_each(docs.data,'$."+f+"') WHERE value=?)";
        else if(['==','>=','<=','>','<'].includes(op)) sql+=" AND json_extract(data,'$."+f+"') "+(op==='=='?'=':op)+" ?";
        else throw new Error('Invalid operator');
        args.push(typeof value==='boolean'?Number(value):value);
      }
      return db.prepare(sql).get(...args).n;
    },
    async query(c, { filters = [], order = 'createdAt', dir = 'desc', limit = 30, cursor } = {}) {
      let sql = 'SELECT id,data FROM docs WHERE collection=?'; const args = [c];
      for (const [key,op,value] of filters) {
        const f = field(key);
        if (op === 'array-contains') { sql += " AND EXISTS(SELECT 1 FROM json_each(docs.data,'$." + f + "') WHERE value=?)"; args.push(value); }
        else if (['==','>=','<=','>','<'].includes(op)) { sql += " AND json_extract(data,'$." + f + "') " + (op === '==' ? '=' : op) + ' ?'; args.push(typeof value === 'boolean' ? Number(value) : value); }
        else throw new Error('Invalid operator');
      }
      const f = field(order); const direction = dir === 'asc' ? 'ASC' : 'DESC';
      if (cursor) {
        const last = await api.get(c,cursor);
        if (last && last[f] !== undefined) {
          sql += " AND (json_extract(data,'$." + f + "') " + (direction === 'ASC' ? '>' : '<') + " ? OR (json_extract(data,'$." + f + "') = ? AND id " + (direction === 'ASC' ? '>' : '<') + ' ?))';
          args.push(last[f],last[f],cursor);
        }
      }
      sql += " ORDER BY json_extract(data,'$." + f + "') " + direction + ', id ' + direction + ' LIMIT ?'; args.push(Math.min(500,limit));
      return db.prepare(sql).all(...args).map(r => ({ ...JSON.parse(r.data), id:r.id }));
    },
    async atomic(fn) {
      // Local operations are serialized so asynchronous callbacks cannot overlap transactions.
      const task = queue.then(async () => { db.exec('BEGIN IMMEDIATE'); try { const result = await fn(api); db.exec('COMMIT'); return result; } catch (e) { db.exec('ROLLBACK'); throw e; } });
      queue = task.catch(() => {}); return task;
    },
    async close() { db.close(); }
  };
  let queue = Promise.resolve();
  return api;
}
async function firebaseStore() {
  const { initializeApp, applicationDefault, getApps } = await import('firebase-admin/app');
  const { getFirestore, FieldPath } = await import('firebase-admin/firestore');
  if (!config.projectId) throw new Error('FIREBASE_PROJECT_ID required');
  const app = getApps()[0] || initializeApp({ projectId: config.projectId, credential: applicationDefault() });
  const db = getFirestore(app);
  const ref = (c,id) => db.collection(c).doc(id);
  const api = {
    async get(c,id) { const d = await ref(c,id).get(); return d.exists ? { ...d.data(), id:d.id } : null; },
    async set(c,id,data) { const { id: _, ...clean } = data; await ref(c,id).set(clean); },
    async del(c,id) { await ref(c,id).delete(); },
    async count(c,filters=[]) {
      let q=db.collection(c);
      for(const [f,op,v] of filters) q=q.where(field(f),op,v);
      return (await q.count().get()).data().count;
    },
    async query(c, { filters = [], order = 'createdAt', dir = 'desc', limit = 30, cursor } = {}) {
      let q = db.collection(c);
      for (const [f,op,v] of filters) q = q.where(field(f),op === '==' ? '==' : op,v);
      q = q.orderBy(field(order),dir === 'asc' ? 'asc' : 'desc').orderBy(FieldPath.documentId(),dir === 'asc' ? 'asc' : 'desc');
      if (cursor) { const d = await ref(c,cursor).get(); if (d.exists) q = q.startAfter(d); }
      const s = await q.limit(Math.min(500,limit)).get(); return s.docs.map(d => ({ ...d.data(), id:d.id }));
    },
    async atomic(fn) {
      return db.runTransaction(async tx => {
        const t = {
          async get(c,id) { const d = await tx.get(ref(c,id)); return d.exists ? { ...d.data(), id:d.id } : null; },
          async set(c,id,data) { const { id: _, ...clean } = data; tx.set(ref(c,id),clean); },
          async del(c,id) { tx.delete(ref(c,id)); }
        };
        return fn(t);
      });
    },
    async close() {}
  };
  return api;
}
export const store = config.mode === 'firebase' ? await firebaseStore() : localStore();
