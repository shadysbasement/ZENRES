import { DatabaseSync } from 'node:sqlite';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

export function signed(body:Uint8Array,signature:string,secret:string) {
	if (!secret || !/^[0-9a-f]{64}$/i.test(signature)) return false;
	return timingSafeEqual(createHmac('sha256',secret).update(body).digest(),Buffer.from(signature,'hex'));
}

export function openLedger(path:string) {
	const db=new DatabaseSync(path);
	db.exec(`
		PRAGMA busy_timeout=3000;
		PRAGMA foreign_keys=ON;
		CREATE TABLE IF NOT EXISTS campaigns (
			token TEXT PRIMARY KEY, owner TEXT NOT NULL, local_id TEXT NOT NULL,
			title TEXT NOT NULL, price INTEGER NOT NULL, layout TEXT NOT NULL,
			created INTEGER NOT NULL, UNIQUE(owner,local_id)
		);
		CREATE TABLE IF NOT EXISTS payments (
			id TEXT PRIMARY KEY, order_id TEXT UNIQUE NOT NULL, token TEXT NOT NULL REFERENCES campaigns(token), amount INTEGER NOT NULL
		);
		CREATE TABLE IF NOT EXISTS refunds (
			id TEXT PRIMARY KEY, payment TEXT NOT NULL, amount INTEGER NOT NULL
		);
		CREATE INDEX IF NOT EXISTS refunds_payment ON refunds(payment);
		CREATE INDEX IF NOT EXISTS payments_token ON payments(token);
	`);
	return {
		close:()=>db.close(),
		register(owner:string,c:{id:string;title:string;price:number;layout:string}) {
			if(!owner || typeof c?.id!=='string'|| !/^[a-f0-9-]{36}$/i.test(c.id) ||
				typeof c.title!=='string'|| !c.title.trim() || c.title.length>100 ||
				!['Classic','Dark poster','Studio','Editorial'].includes(c.layout) || !Number.isFinite(c.price) ||
				c.price<=0 || c.price>999999999 || Math.abs(c.price*100-Math.round(c.price*100))>0.0001) return false;
			db.prepare('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?) ON CONFLICT(owner,local_id) DO NOTHING')
				.run(randomUUID(),owner,c.id,c.title.trim(),Math.round(c.price*100),c.layout,Date.now());
			return true;
		},
		list(owner:string) {
			return db.prepare(`SELECT c.token,c.local_id AS id,c.title,c.price,c.layout,c.created,
				count(p.id) AS captures,
				coalesce(sum(CASE WHEN p.id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM refunds WHERE payment=p.id) THEN 1 ELSE 0 END),0) AS retained, coalesce(sum(p.amount),0) AS gross,
				coalesce(sum(min(p.amount,coalesce((SELECT sum(amount) FROM refunds WHERE payment=p.id),0))),0) AS refunded
				FROM campaigns c LEFT JOIN payments p ON c.token=p.token
				WHERE c.owner=? GROUP BY c.token ORDER BY c.created DESC`).all(owner);
		},
		receive(body:Uint8Array,signature:string,secret:string) {
			if(!signed(body,signature,secret)) return 401;
			let event;
			try {event=JSON.parse(new TextDecoder().decode(body));} catch {return 400;}
			const refund=event?.event==='refund.processed';
			if(!refund && event?.event!=='payment.captured') return 204;
			const row=event.payload?.[refund?'refund':'payment']?.entity;
			const validId=(id:unknown)=>typeof id==='string' && /^[a-zA-Z0-9_-]{1,100}$/.test(id);
			if(!validId(row?.id)||!Number.isSafeInteger(row.amount)||row.amount<=0||row.currency!=='INR')return 400;
			if(refund) {
				if(!validId(row.payment_id)||row.status!=='processed')return 400;
				// A refund can arrive before its payment. Keep both idempotent.
				db.prepare('INSERT INTO refunds VALUES(?,?,?) ON CONFLICT DO NOTHING').run(row.id,row.payment_id,row.amount);
			} else {
				const token=row.notes?.aspn_campaign;
				if(!token)return 204;
				if(typeof token!=='string'||!validId(row.order_id)||row.status!=='captured')return 400;
				db.prepare(`INSERT INTO payments SELECT ?,?,token,price FROM campaigns
					WHERE token=? AND price=? ON CONFLICT DO NOTHING`).run(row.id,row.order_id,token,row.amount);
			}
			return 204;
		}
	};
}

let ledger:ReturnType<typeof openLedger>|undefined;
export function database(path:string) {
	return ledger ??= openLedger(path);
}
