import {requireUser} from '../../lib/server/auth.js';
import {changePassword,logout} from '../actions.js';
import {Brand,Notice} from '../ui.js';
export const dynamic='force-dynamic';
export default async function Password({searchParams}){
 const u=await requireUser(true),{notice}=await searchParams;
 return <div className="auth-wrap"><div className="auth-panel"><Brand/><h1>Change password</h1><p>{u.needsPasswordChange?'Set a private password to continue.':'Choose a new password.'} Use at least 12 characters.</p><Notice notice={notice}/><form action={changePassword} className="stack"><label>Current password<input name="current" type="password" autoComplete="current-password" required maxLength={128}/></label><label>New password<input name="next" type="password" autoComplete="new-password" minLength={12} maxLength={128} required/></label><button>Update password</button></form><form action={logout}><button className="quiet">Sign out</button></form></div></div>
}
