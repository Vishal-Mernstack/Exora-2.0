import 'server-only';
import {db} from './db.js';
import {scope,dayKey,LEAD_STATES,TASK_STATES} from '../policy.mjs';
function counts(rows,states){return Object.fromEntries(states.map(s=>[s,rows.find(r=>r._id===s)?.count||0]))}
export async function metricsFor(user){
 const d=await db(),filter=scope(user),today=dayKey();
 const [lr,tr,overdue,employees]=await Promise.all([
   d.collection('leads').aggregate([{$match:filter},{$group:{_id:'$status',count:{$sum:1}}}]).toArray(),
   d.collection('tasks').aggregate([{$match:filter},{$group:{_id:'$status',count:{$sum:1}}}]).toArray(),
   d.collection('tasks').countDocuments({...filter,status:{$in:['open','in_progress']},dueDate:{$lt:today}}),
   user.role==='employee'?Promise.resolve(1):d.collection('users').countDocuments({active:true,...(user.role==='admin'?{}:{departmentId:user.departmentId})})
 ]);
 return {leads:counts(lr,LEAD_STATES),tasks:counts(tr,TASK_STATES),overdue,employees,date:today};
}
