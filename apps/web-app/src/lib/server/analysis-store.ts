import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';

export function openStore(file:string){
 const db=new DatabaseSync(file);
 db.exec(`PRAGMA busy_timeout=3000;
  CREATE TABLE IF NOT EXISTS analyses (
   id TEXT PRIMARY KEY, owner TEXT NOT NULL, created INTEGER NOT NULL,
   title TEXT NOT NULL, body TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS analyses_owner ON analyses(owner,created);`);
 return {
  close:()=>db.close(),
  save(owner:string,title:string,body:string){
   const id=randomUUID();
   db.prepare('INSERT INTO analyses VALUES(?,?,?,?,?)').run(id,owner,Date.now(),title,body);
   return id;
  },
  list(owner:string){
   return db.prepare('SELECT id,title,created FROM analyses WHERE owner=? ORDER BY created DESC,rowid DESC LIMIT 50').all(owner);
  },
  read(owner:string,id:string){
   return db.prepare('SELECT body FROM analyses WHERE owner=? AND id=?').get(owner,id)?.body as string|undefined;
  }
 };
}
