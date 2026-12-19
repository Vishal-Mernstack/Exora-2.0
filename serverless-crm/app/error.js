'use client';
export default function ErrorScreen({reset}){return <main className="auth-wrap"><div className="auth-panel"><h1>Workspace unavailable</h1><p>Try again or ask your administrator to check the database configuration.</p><button onClick={reset}>Retry</button><a href="/login">Back to login</a></div></main>}
