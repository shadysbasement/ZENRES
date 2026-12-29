import {it,expect} from 'vitest';
import {openLedger} from './aspn';
import {createHmac,randomUUID} from 'node:crypto';

it('isolates accounts and reconciles signed events once, including early refunds',()=>{
	const db=openLedger(':memory:');
	const c={id:randomUUID(),title:'Mouse',price:600,layout:'Classic'};
	db.register('A',c);
	db.register('A',c);
	expect(db.list('A')).toHaveLength(1);
	expect(db.list('B')).toEqual([]);
	const token=db.list('A')[0].token;
	function send(refund:boolean,amount:number,secret='test',id='p1'){
		const data=Buffer.from(JSON.stringify({event:refund?'refund.processed':'payment.captured',payload:{
			[refund?'refund':'payment']:{entity:{id:refund?'r1':id,status:refund?'processed':'captured',
			payment_id:'p1',order_id:'order1',amount,currency:'INR',notes:{aspn_campaign:token}}}
		}}));
		return db.receive(data,createHmac('sha256',secret).update(data).digest('hex'),'test');
	}
	expect(send(false,60000,'wrong')).toBe(401);
	send(false,30000);
	expect(db.list('A')[0].captures).toBe(0);
	send(true,5000);send(true,5000);
	send(false,60000);send(false,60000);send(false,60000,'test','p2');
	expect(db.list('A')[0]).toMatchObject({captures:1,retained:0,gross:60000,refunded:5000});
	db.close();
});

import {readLimited} from './aspn-body';
it('limits raw bytes even without content-length',async()=>{
	const req=()=>new Request('http://localhost',{method:'POST',body:'₹'});
	await expect(readLimited(req(),2)).rejects.toMatchObject({status:413});
	expect(await readLimited(req(),3)).toEqual(new TextEncoder().encode('₹'));
});
