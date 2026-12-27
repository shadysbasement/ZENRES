import {expect,it} from 'vitest';
import postgres from 'postgres';
import {clientScope,historyStore} from './client-history';

it('only grants cross-client access to explicit internal account IDs',()=>{
 expect(clientScope('','abc')).toBeNull();
 expect(clientScope('abc','xyz','abcde')).toBeNull();
 expect(clientScope('abc',null)).toEqual({account:'abc',staff:false});
 expect(clientScope('dev','xyz','ops, dev')).toEqual({account:'xyz',staff:true});
});

it.skipIf(!process.env.ASPN_TEST_SOCKET)('isolates history, reports and deletes in PostgreSQL',async()=>{
 const sql=postgres({host:process.env.ASPN_TEST_SOCKET,database:'postgres',max:1});
 const db=historyStore(sql);
 const abc=crypto.randomUUID(),xyz=crypto.randomUUID();
 try{
  await db.setup();
  await db.profile(abc,'ABC','abc@example.test');
  await db.profile(xyz,'XYZ','xyz@example.test');
  const files=['original','comparison','final'].map(name=>Buffer.from('%PDF-'+name));
  const id=await db.save(abc,'staff','Table','{"price":25}',files);
  expect(await db.list(xyz)).toHaveLength(0);
  expect(await db.list(abc)).toHaveLength(1);
  expect(await db.read(abc,id,'snapshot')).toEqual({price:25});
  for(const col of ['snapshot','original','comparison','final_pdf'] as const)
   expect(await db.read(xyz,id,col)).toBeUndefined();
  expect(await db.remove(xyz,id)).toBe(0);
  expect(await db.read(abc,id,'final_pdf')).toEqual(files[2]);
  expect(await db.remove(abc,id)).toBe(1);
  expect(await db.list(abc)).toHaveLength(0);
 }finally{await sql.end()}
});
