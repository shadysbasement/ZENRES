import postgres from 'postgres';

export function historyStore(sql: postgres.Sql) {
 async function setup(){
  await sql`CREATE TABLE IF NOT EXISTS aspn_clients (
   account text PRIMARY KEY, label text NOT NULL, email text NOT NULL)`;
  await sql`CREATE TABLE IF NOT EXISTS aspn_reports (
   id uuid PRIMARY KEY, account text NOT NULL REFERENCES aspn_clients(account),
   author text NOT NULL, created timestamptz NOT NULL DEFAULT now(),
   title text NOT NULL, snapshot jsonb NOT NULL, original bytea NOT NULL,
   comparison bytea NOT NULL, final_pdf bytea NOT NULL)`;
  await sql`CREATE INDEX IF NOT EXISTS aspn_client_history ON aspn_reports(account,created DESC)`;
 }
 return {
  setup,
  async profile(id:string,label:string,email:string){
   await sql`INSERT INTO aspn_clients VALUES (${id},${label},${email})
    ON CONFLICT(account) DO UPDATE SET label=excluded.label,email=excluded.email`;
  },
  clients:()=>sql`SELECT account,label,email FROM aspn_clients ORDER BY label`,
  list:(account:string)=>sql`SELECT id,title,created FROM aspn_reports WHERE account=${account} ORDER BY created DESC`,
  async save(account:string,author:string,title:string,snapshot:string,files:Buffer[]){
   const id=crypto.randomUUID();
   await sql`INSERT INTO aspn_reports(id,account,author,title,snapshot,original,comparison,final_pdf)
    VALUES(${id},${account},${author},${title},${snapshot}::text::jsonb,${files[0]},${files[1]},${files[2]})`;
   return id;
  },
  async read(account:string,id:string,column:'snapshot'|'original'|'comparison'|'final_pdf'){
   const [row]=await sql`SELECT ${sql(column)} AS data FROM aspn_reports WHERE account=${account} AND id=${id}`;
   return row?.data;
  },
  async remove(account:string,id:string){
   return (await sql`DELETE FROM aspn_reports WHERE account=${account} AND id=${id}`).count;
  }
 };
}

export function clientScope(user:string,requested:string|null,staffIds=''){
 const staff=staffIds.split(',').some(value=>value.trim()===user && !!user);
 if(!user || (requested && requested!==user && !staff))return null;
 return {account:requested||user,staff};
}
