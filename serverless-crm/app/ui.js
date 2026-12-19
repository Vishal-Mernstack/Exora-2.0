import { logout } from "./actions.js";
export function Brand() {
  return (
    <div className="brand">
      <div className="brand-icon">X</div>
      <div>
        <strong>EXORA</strong>
        <small>OPERATIONS</small>
      </div>
    </div>
  );
}
export function Shell({ user, active, children }) {
  const nav = [
    ["dashboard", "Overview"],
    ["leads", "Leads"],
    ["tasks", "Tasks"],
    ...(user.role === "employee" ? [] : [["team", "Team"]]),
  ];
  return (
    <div className="shell">
      <aside>
        <Brand />
        <nav>
          {nav.map(([url, label]) => (
            <a key={url} className={active === url ? "active" : ""} href={"/" + url}>
              {label}
            </a>
          ))}
        </nav>
        <div className="profile">
          <strong>{user.name}</strong>
          <small>{user.role}</small>
          <a href="/password">Change password</a>
          <form action={logout}>
            <button className="quiet">Sign out</button>
          </form>
        </div>
      </aside>
      <main>{children}</main>
    </div>
  );
}
export function Header({ title, sub }) {
  return (
    <header>
      <h1>{title}</h1>
      <p>{sub}</p>
    </header>
  );
}
export function Notice({ notice }) {
  const messages = {
    saved: "Changes saved.",
    failed:
      "Request could not be completed. Check permissions, required fields or refresh for the latest version.",
    invalid: "Unable to sign in. Check credentials or wait before retrying.",
    password: "Password updated. Sign in again.",
    generated: "Priorities are ready.",
    cached: "Showing the saved priorities.",
    limited: "Request limit reached. Your local summary is still available.",
    busy: "A brief is being prepared. Refresh shortly.",
    access:
      "OpenRouter declined the request. Ask your administrator to check the key and free model access.",
    ai_invalid: "The AI response could not be verified. Showing the local summary.",
    unavailable: "Free AI is unavailable. Showing the local summary.",
  };
  return Object.hasOwn(messages, notice) ? (
    <div
      role="status"
      className={"notice " + (["failed", "invalid"].includes(notice) ? "warning" : "")}
    >
      {messages[notice]}
    </div>
  ) : null;
}
export function Input({ label, name, type = "text", required = true, maxLength, minLength }) {
  return (
    <label>
      {label}
      <input
        name={name}
        type={type}
        required={required}
        maxLength={maxLength}
        minLength={minLength}
        autoComplete={type === "password" ? "new-password" : undefined}
      />
    </label>
  );
}
export function Select({ label, name, options, defaultValue }) {
  return (
    <label>
      {label}
      <select name={name} required defaultValue={defaultValue}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
export function State({ status }) {
  return <span className={"status " + status}>{status.replaceAll("_", " ")}</span>;
}
export function PageNav({ page, hasNext, path }) {
  return (
    <div className="pagination">
      {page > 1 ? <a href={path + "?page=" + (page - 1)}>← Previous</a> : <span />}
      <span>Page {page}</span>
      {hasNext ? <a href={path + "?page=" + (page + 1)}>Next →</a> : <span />}
    </div>
  );
}
export function pageNumber(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 2000 ? n : 1;
}
