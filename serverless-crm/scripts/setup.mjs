import {MongoClient} from 'mongodb';
import {hashPassword} from '../lib/crypto.mjs';
import {emailField,passwordField} from '../lib/policy.mjs';
const uri=process.env.MONGODB_URI;
if(!uri)throw new Error('Set MONGODB_URI in .env.local');
const client=new MongoClient(uri,{maxPoolSize:2,serverSelectionTimeoutMS:10000});
try{
 await client.connect();
 const d=client.db(process.env.MONGODB_DB||'exora_crm');
 await Promise.all([
 d.collection('users').createIndex({email:1},{unique:true}),
 d.collection('users').createIndex({departmentId:1,active:1}),
 d.collection('departments').createIndex({key:1},{unique:true}),
 d.collection('sessions').createIndex({expiresAt:1},{expireAfterSeconds:0}),
 d.collection('sessions').createIndex({userId:1}),
 d.collection('limits').createIndex({expiresAt:1},{expireAfterSeconds:0}),
 d.collection('summaries').createIndex({expiresAt:1},{expireAfterSeconds:0}),
 d.collection('audit').createIndex({at:-1}),
 ...['leads','tasks'].flatMap(n=>[
  d.collection(n).createIndex({updatedAt:-1,_id:-1}),
  d.collection(n).createIndex({departmentId:1,updatedAt:-1,_id:-1}),
  d.collection(n).createIndex({departmentId:1,ownerId:1,updatedAt:-1,_id:-1}),
  d.collection(n).createIndex({departmentId:1,ownerId:1,status:1})
 ]),
 d.collection('tasks').createIndex({status:1,dueDate:1}),
 d.collection('tasks').createIndex({departmentId:1,status:1,dueDate:1})
 ]);
 for(const name of ['Sales','Operations','Human Resources','Marketing','Finance','Engineering']){
  await d.collection('departments').updateOne({key:name.toLowerCase()},{$setOnInsert:{name,key:name.toLowerCase(),createdAt:new Date()}},{upsert:true});
 }
 if(!await d.collection('users').findOne({role:'admin'})){
  const email=emailField(process.env.BOOTSTRAP_ADMIN_EMAIL),password=passwordField(process.env.BOOTSTRAP_ADMIN_PASSWORD);
  const department=await d.collection('departments').findOne({key:'operations'});
  await d.collection('users').insertOne({name:'Administrator',email,passwordHash:await hashPassword(password),role:'admin',departmentId:String(department._id),active:true,needsPasswordChange:true,authVersion:1,createdAt:new Date()});
  console.log('Initial admin created. Change password at first sign-in. Remove bootstrap credentials now.');
 }else console.log('Admin already exists; unchanged.');
 console.log('Database indexes ready.');
}finally{await client.close()}
