import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
const derive=promisify(scrypt);
const opts={N:32768,r:8,p:3,maxmem:64*1024*1024};
export const digest=value=>createHash('sha256').update(value).digest('hex');
export const sessionToken=()=>randomBytes(32).toString('hex');
export async function hashPassword(password){
 const salt=randomBytes(16).toString('hex');
 const key=await derive(password,salt,64,opts);
 return `scrypt-v1$${salt}$${key.toString('hex')}`;
}
export async function verifyPassword(password,stored){
 const [scheme,salt,hex]=String(stored??'').split('$');
 const valid=scheme==='scrypt-v1'&&/^[a-f0-9]{32}$/.test(salt??'')&&/^[a-f0-9]{128}$/.test(hex??'');
 const expected=Buffer.from(valid?hex:'0'.repeat(128),'hex');
 const actual=await derive(password,valid?salt:'0'.repeat(32),64,opts);
 return valid&&timingSafeEqual(expected,actual);
}
