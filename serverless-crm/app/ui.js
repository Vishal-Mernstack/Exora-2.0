import { allowed, modules } from "../lib/features.mjs";
import { logout } from "./actions.js";
import { Icon } from "./icons.js";
export function Brand() {
  return (
    <div className="brand">
      <svg width="33" height="33" viewBox="0 0 36 36" aria-hidden="true">
        <rect width="36" height="36" rx="10" fill="#315bda" />
        <path d="M10 8h18l-4.8 5H7.5zM10 15.5h14L19 20.5H7.5zM10 23h18l-5 5H7.5z" fill="white" />
      </svg>
      <strong>Exora</strong>
      <span>CRM</span>
    </div>
  );
}
export function Avatar({ name }) {
  const parts = (name.trim() || "?").split(/\s+/);
  const initials = (parts[0][0] + (parts.length > 1 ? parts.at(-1)[0] : "")).toUpperCase();
  return (
    <span aria-hidden="true" className={"avatar tone-" + (name.charCodeAt(0) % 5)}>
      {initials}
    </span>
  );
}
export function displayDay(day, year = false) {
  return new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    ...(year ? { year: "numeric" } : {}),
  });
}
export function labelFor(key) {
  const value =
    {
      callback: "Call back",
      untouched: "New",
      not_interested: "Not interested",
      unmarked: "Unmarked",
      leave: "On leave",
      in_progress: "In progress",
      interview_scheduled: "Interview scheduled",
    }[key] || key.replaceAll("_", " ");
  return value.charAt(0).toUpperCase() + value.slice(1);
}
function Account({ user }) {
  return (
    <details className="account">
      <summary aria-label="Account menu">
        <Avatar name={user.name} />
        <span className="who">
          <b>{user.name}</b>
          <small>{labelFor(user.role)}</small>
        </span>
        <Icon name="chevron" size={16} />
      </summary>
      <div className="account-menu">
        <a href="/password">
          <Icon name="lock" size={16} />
          Change password
        </a>
        <form action={logout}>
          <button>
            <Icon name="logout" size={16} />
            Sign out
          </button>
        </form>
      </div>
    </details>
  );
}
export function Shell({ user, active, children }) {
  const nav = [
    { id: "dashboard", title: "Dashboard", group: "Workspace" },
    ...modules,
    { id: "access", title: "Feature access", group: "Admin" },
  ].filter((m) => allowed(user, m.id));
  const groups = [...new Set(nav.map((m) => m.group))].map((group) => [
    group,
    nav.filter((m) => m.group === group).map((m) => [m.id, m.title]),
  ]);
  const links = groups.map(([title, rows]) => (
    <div className="nav-group" key={title}>
      <div className="nav-heading">{title}</div>
      {rows.map(([key, label]) => (
        <a key={key} href={"/" + key} aria-current={key === active ? "page" : undefined}>
          <Icon name={key} />
          {label}
        </a>
      ))}
    </div>
  ));
  return (
    <div className="shell">
      <a className="skip" href="#content">
        Skip to content
      </a>
      <aside className="sidebar">
        <a href="/dashboard" aria-label="Exora CRM home">
          <Brand />
        </a>
        <nav aria-label="Main">{links}</nav>
        <Account user={user} />
      </aside>
      <div className="mobile-bar">
        <a href="/dashboard">
          <Brand />
        </a>
        <details className="mobile-menu">
          <summary>
            <Icon name="menu" />
            Menu
          </summary>
          <nav aria-label="Main">
            {links}
            <Account user={user} />
          </nav>
        </details>
      </div>
      <main id="content">{children}</main>
    </div>
  );
}
export function Header({ title, sub, children }) {
  return (
    <header className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className="head-actions">{children}</div>}
    </header>
  );
}
export function NewLink({ href, children, secondary = false }) {
  return (
    <a className={secondary ? "button quiet" : "button"} href={href}>
      <Icon name="plus" size={17} />
      {children}
    </a>
  );
}
export function Empty({ icon, title, children }) {
  return (
    <div className="empty">
      <span className="tile">
        <Icon name={icon} size={22} />
      </span>
      <h3>{title}</h3>
      {children}
    </div>
  );
}

export function Notice({ notice }) {
  const messages = {
    missing: "This record is unavailable. Choose a record from the list.",
    saved: "Changes saved.",
    outdated:
      "These settings changed in another session. Review the current selection and save again.",
    in: "Checked in. Your start time is recorded.",
    out: "Checked out. Your finish time is recorded.",
    assign: "Task assigned. It’s in the recipient’s Tasks list.",
    transfer: "Task reassigned. The deadline and progress are unchanged.",
    refer: "Candidate shared with the HR inbox.",
    newCandidate: "Candidate shared with the HR inbox.",
    cancelled: "Preview cancelled. No changes were made.",
    posted: "Your update was posted. Closed conversations are under Closed.",
    duplicate: "You already have an open referral for this lead. Reply to that conversation.",
    syntax: "I couldn’t match that command. Try one of the examples below, one action at a time.",
    date: "Check the date. Use today, tomorrow or YYYY-MM-DD for new tasks. Reassignment keeps the original deadline.",
    stale: "The record changed. Refresh and review the latest details.",
    expired: "This preview has expired or was already used. Create a fresh preview.",
    forbidden: "Your account cannot perform this action.",
    slow: "Too many requests. Please wait one minute.",
    punch: "This action doesn’t match your attendance today. Check your current entry.",
    lead: "No matching lead in your workspace. Check the full name or refer a new candidate.",
    hr: "The Human Resources department is missing. Ask an admin to run database setup.",
    contact: "Enter a valid phone number or email for this candidate.",
    person: "No matching active account in your team. Try the full name or email.",
    task: "No matching unfinished task. Check the title or choose Edit under Tasks.",
    same: "This person already owns the task.",
    ambiguousTask:
      "Several unfinished tasks have that title. Choose Edit next to the task you want.",
    ambiguous: "More than one team member has that name. Use their email instead.",
    ambiguousLead:
      "Several leads have that name. Choose Edit and then Refer to HR on the correct lead.",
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
  return typeof notice === "string" && Object.hasOwn(messages, notice) ? (
    <div
      role="status"
      className={
        "notice " +
        (![
          "saved",
          "in",
          "out",
          "assign",
          "transfer",
          "refer",
          "newCandidate",
          "cancelled",
          "posted",
          "generated",
          "password",
          "cached",
        ].includes(notice)
          ? "warning"
          : "")
      }
    >
      {messages[notice]}
    </div>
  ) : null;
}
export function Input({ label, name, type = "text", required = true, maxLength, minLength }) {
  return (
    <label>
      {label}
      {!required ? " (optional)" : ""}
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
export function Select({ label, name, options, defaultValue, placeholder }) {
  return (
    <label>
      {label}
      <select name={name} required defaultValue={defaultValue ?? (placeholder ? "" : undefined)}>
        {placeholder && (
          <option disabled value="">
            {placeholder}
          </option>
        )}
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
  return <span className={"status " + status}>{labelFor(status)}</span>;
}
export function PageNav({ page, hasNext, path, query = "" }) {
  if (page === 1 && !hasNext) return null;
  return (
    <div className="pagination">
      {page > 1 ? <a href={path + "?page=" + (page - 1) + query}>← Previous</a> : <span />}
      <span>Page {page}</span>
      {hasNext ? <a href={path + "?page=" + (page + 1) + query}>Next →</a> : <span />}
    </div>
  );
}
export function pageNumber(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 2000 ? n : 1;
}
