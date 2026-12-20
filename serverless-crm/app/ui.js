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
    ["commands", "Commands"],
    ...(user.role === "student"
      ? []
      : [
          ["leads", "Leads"],
          ["referrals", "HR referrals"],
        ]),
    ["tasks", "Tasks"],
    ["attendance", "Attendance"],
    ...(["admin", "manager"].includes(user.role) ? [["team", "Team"]] : []),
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
    task: "No matching unfinished task. Check the title or choose Reassign under Tasks.",
    same: "This person already owns the task.",
    ambiguousTask:
      "Several unfinished tasks have that title. Choose Reassign on the task you want.",
    ambiguous: "More than one team member has that name. Use their email instead.",
    ambiguousLead: "Several leads have that name. Choose Refer to HR on the correct lead.",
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
export function PageNav({ page, hasNext, path, query = "" }) {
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
