import {requireUser} from '../../lib/server/auth.js';
import {summaryFor} from '../../lib/server/ai.js';
import {generateSummary} from '../actions.js';
import {Shell,Header,Notice} from '../ui.js';
export const dynamic='force-dynamic';
export default async function Dashboard({searchParams}){
 const user=await requireUser(),{notice}=await searchParams;
 const view=await summaryFor(user),m=view.metrics,totalLeads=Object.values(m.leads).reduce((a,b)=>a+b,0),totalTasks=Object.values(m.tasks).reduce((a,b)=>a+b,0);
 return <Shell user={user} active="dashboard"><Header title="Overview" sub={(user.role==='admin'?'Organization':user.role==='manager'?'Department':'Your workspace')+' · '+m.date+' (IST)'}/><Notice notice={notice}/>
 <div className="stat-grid">{[['Team members',m.employees],['Total leads',totalLeads],['Tasks completed',m.tasks.completed],['Overdue tasks',m.overdue]].map(([label,value])=><section className="stat" key={label}><small>{label}</small><strong>{value}</strong></section>)}</div>
 <div className="two-cols"><section className="panel"><h2>Sales pipeline</h2>{Object.entries(m.leads).map(([name,n])=><div className="barline" key={name}><div><span>{name.replaceAll('_',' ')}</span><b>{n}</b></div><progress value={n} max={Math.max(1,totalLeads)}/></div>)}<a href="/leads" className="link">View leads →</a></section><section className="panel"><h2>Task progress</h2>{Object.entries(m.tasks).map(([name,n])=><div className="barline" key={name}><div><span>{name.replaceAll('_',' ')}</span><b>{n}</b></div><progress value={n} max={Math.max(1,totalTasks)}/></div>)}<a href="/tasks" className="link">View tasks →</a></section></div>
 <section className="panel intelligence"><div className="panel-top"><div><small className="ai-tag">{view.source}</small><h2>Executive brief</h2></div><form action={generateSummary}><button>Generate AI summary</button></form></div><p className="brief">{view.text}</p>{view.reason&&<small>{view.reason}</small>}<p className="muted">Only scoped aggregate counts are used. AI summaries may contain mistakes; verify against the dashboard.</p></section></Shell>
}
