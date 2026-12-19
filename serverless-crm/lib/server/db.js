import 'server-only';
import { MongoClient, ObjectId } from 'mongodb';
import {validId} from '../policy.mjs';
let promise;
const config={maxPoolSize:5,minPoolSize:0,maxIdleTimeMS:30000,serverSelectionTimeoutMS:5000,waitQueueTimeoutMS:5000};
export async function db(){
 if(!process.env.MONGODB_URI)throw new Error('Database not configured');
 if(!promise){
   const client=new MongoClient(process.env.MONGODB_URI,config);
   promise=client.connect().catch(async err=>{promise=undefined;await client.close().catch(()=>{});throw err});
 }
 return (await promise).db(process.env.MONGODB_DB||'exora_crm');
}
export const oid=value=>new ObjectId(validId(value));
export function safeUser(doc){return {id:String(doc._id),name:doc.name,email:doc.email,departmentId:doc.departmentId,role:doc.role,active:doc.active,needsPasswordChange:doc.needsPasswordChange,authVersion:doc.authVersion}}
export async function audit(d,user,action,target){await d.collection('audit').insertOne({at:new Date(),actorId:user.id,action,target:String(target).slice(0,100)})}
