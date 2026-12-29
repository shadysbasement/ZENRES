import {it,expect} from 'vitest';
import {openStore} from './analysis-store';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
it('recovers independent analysis revisions after restart and scopes by owner and database',()=>{
 const dir=mkdtempSync(join(tmpdir(),'aspn-'));
 try{
  const file=join(dir,'dev.sqlite');
  let db=openStore(file);
  const first=db.save('alice','Valve','{"price":100}');
  db.save('alice','Valve','{"price":95}');
  db.close();
  db=openStore(file);
  expect(db.list('alice')).toHaveLength(2);
  expect(db.read('alice',first)).toBe('{"price":100}');
  expect(db.read('bob',first)).toBeUndefined();
  expect(db.list('bob')).toEqual([]);
  const other=openStore(join(dir,'test.sqlite'));
  expect(other.list('alice')).toEqual([]);
  other.close();db.close();
 } finally{rmSync(dir,{recursive:true,force:true})}
});
