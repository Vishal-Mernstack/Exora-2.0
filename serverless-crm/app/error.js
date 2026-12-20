"use client";
export default function ErrorScreen({ reset }) {
  return (
    <main className="auth-wrap">
      <section className="auth-panel" role="alert">
        <h1>This workspace is unavailable</h1>
        <p>Your other workspaces may still be available.</p>
        <button onClick={reset}>Retry</button>
        <nav aria-label="Workspace recovery">
          <a className="link" href="/dashboard">
            Overview
          </a>
          <a className="link" href="/leads">
            Leads
          </a>
          <a className="link" href="/tasks">
            Tasks
          </a>
          <a className="link" href="/login">
            Sign in
          </a>
        </nav>
      </section>
    </main>
  );
}
