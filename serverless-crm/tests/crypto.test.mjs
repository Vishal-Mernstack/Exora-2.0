import {test} from 'node:test';import assert from 'node:assert/strict';
import {hashPassword,verifyPassword,sessionToken,digest} from '../lib/crypto.mjs';
test('salted scrypt and correct password verification',async()=>{const p='unit-only-passphrase';const a=await hashPassword(p),b=await hashPassword(p);assert.notEqual(a,b);assert.ok(await verifyPassword(p,a));assert.equal(await verifyPassword('wrong',a),false);assert.equal(await verifyPassword(p,'malformed'),false)});
test('opaque tokens have 256 bits; store only digest',()=>{const a=sessionToken(),b=sessionToken();assert.match(a,/^[0-9a-f]{64}$/);assert.notEqual(a,b);assert.notEqual(a,digest(a));assert.equal(digest(a).length,64)});
