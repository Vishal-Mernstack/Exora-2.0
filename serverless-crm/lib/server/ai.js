import 'server-only';
import {db} from './db.js';
import {rateLimit} from './auth.js';
import {metricsFor} from './metrics.js';
import {deterministicBrief,dayKey,scope} from '../policy.mjs';
import {digest} from '../crypto.mjs';
export async function summaryFor(user,allowAI=false){
 const metrics=await metricsFor(user),fallback=deterministicBrief(metrics),d=await db();
 const key=digest(JSON.stringify({scope:scope(user),version:1,metrics,model:process.env.AI_MODEL||''}));
 const base={metrics,text:fallback,source:'Rule-based summary',date:dayKey()};
 // Explicit opt-in; no external calls without configured free model.
 const model=process.env.AI_MODEL||'';
 if(process.env.AI_ENABLED!=='true'||!process.env.OPENROUTER_API_KEY||!(model.endsWith(':free')||model==='openrouter/free'))return {...base,reason:'AI disabled or no free model configured.'};
 const cached=await d.collection('summaries').findOne({_id:key,expiresAt:{$gt:new Date()}});
 if(cached)return {...base,text:cached.text,source:'AI · cached'};
 if(!allowAI)return base;
 if(!(await rateLimit('ai-user:'+user.id,3,3600000)))return {...base,reason:'Hourly AI limit reached; local summary shown.'};
 const max=Math.min(100,Math.max(1,Number(process.env.AI_DAILY_LIMIT)||10));
 if(!(await rateLimit('ai-global',max,86400000)))return {...base,reason:'Daily AI limit reached; local summary shown.'};
 try{
   const response=await fetch('https://openrouter.ai/api/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+process.env.OPENROUTER_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({model,messages:[{role:'system',content:'Summarize these aggregate CRM counts only. Never invent numbers or facts. Give a short management overview and two operational suggestions. Plain text only; no names, individual rankings or employment decisions.'},{role:'user',content:JSON.stringify(metrics)}],max_tokens:250,temperature:0.2,provider:{allow_fallbacks:false}}),signal:AbortSignal.timeout(12000),cache:'no-store'});
   if(!response.ok)throw new Error('Provider unavailable');
   const result=await response.json(),text=result.choices?.[0]?.message?.content;
   if(typeof text!=='string'||!text.trim())throw new Error('Empty answer');
   const safe=text.trim().slice(0,2000);
   await d.collection('summaries').updateOne({_id:key},{$set:{text:safe,expiresAt:new Date(Date.now()+15*60000)}},{upsert:true});
   return {...base,text:safe,source:'AI-generated summary'};
 }catch{return {...base,reason:'AI unavailable; local summary shown.'}}
}
