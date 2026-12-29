import {expect, test} from 'vitest';
import {aspnAccess, aspnRoute} from './aspn-access';
const user = {id:'1',email:'Owner@example.org'};
test('requires authenticated identity and exact explicit membership',()=>{
	expect(aspnAccess(null,'owner@example.org')).toBe(401);
	expect(aspnAccess(user,undefined)).toBe(403);
	expect(aspnAccess(user,'other@example.org')).toBe(403);
	expect(aspnAccess(user,'owner@example.org.invalid')).toBe(403);
	expect(aspnAccess(user,'owner@example.org')).toBe(200);
});
test('dedicated instance excludes unrelated services and local APIs',()=>{
	for(const route of ['/(app)/aspn','/api/aspn/search','/api/aspn/analyses','/api/aspn/rate'])expect(aspnRoute(route)).toBe(true);
	for(const route of [null,'/(app)/','/api/aspn/events','/api/aspn/products','/ops-vault'])expect(aspnRoute(route)).toBe(false);
});

import {aspnPolicy} from './aspn-access';
test('shared workspace preserves the owner shell and isolates ASPN clients',()=>{
	const config={ASPN_ALLOWED_EMAILS:user.email,ASPN_CLIENT_EMAILS:'client@example.org'};
	expect(aspnPolicy(user,'app.zenres.in',config)).toMatchObject({only:false,status:200});
	expect(aspnPolicy({...user,email:'client@example.org'},'app.zenres.in',config)).toMatchObject({only:true,status:200});
	expect(aspnPolicy(user,'app.zenres.in',{})).toMatchObject({hosted:true,status:403});
	expect(aspnPolicy(null,'localhost',{}).hosted).toBe(false);
});
