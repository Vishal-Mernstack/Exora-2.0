import {login} from '../actions.js';
import {Brand,Notice} from '../ui.js';
import {userFromSession} from '../../lib/server/auth.js';
import {redirect} from 'next/navigation';
export const dynamic='force-dynamic';
export default async function Login({searchParams}){
 const user=await userFromSession();if(user)redirect(user.needsPasswordChange?'/password':'/dashboard');
 const {notice}=await searchParams;
 return <div className="auth-wrap"><div className="auth-panel"><Brand/><h1>Welcome back</h1><p>Sign in to your organization workspace.</p><Notice notice={notice}/><form action={login} className="stack"><label>Work email<input name="email" type="email" autoComplete="username" required maxLength={254}/></label><label>Password<input name="password" type="password" autoComplete="current-password" required maxLength={128}/></label><button>Sign in</button></form><small>Access is provided by your administrator.</small></div></div>
}
