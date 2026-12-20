import { requireFeature } from "../../lib/server/auth.js";
import { db, oid } from "../../lib/server/db.js";
import { Icon } from "../icons.js";
import { redirect } from "next/navigation";
import { addDepartment, addUser, deactivateUser } from "../actions.js";
import { Avatar, labelFor, NewLink, Shell, Header, Notice, Input, Select } from "../ui.js";
export const dynamic = "force-dynamic";
export default async function Team({ searchParams }) {
  const user = await requireFeature("team");
  if (!["admin", "manager"].includes(user.role)) redirect("/dashboard");
  const { notice, add, q } = await searchParams,
    d = await db(),
    admin = user.role === "admin";
  const [team, depts] = await Promise.all([
    d
      .collection("users")
      .find(admin ? {} : { departmentId: user.departmentId }, {
        projection: { name: 1, email: 1, departmentId: 1, role: 1, active: 1 },
      })
      .sort({ name: 1 })
      .limit(300)
      .toArray(),
    d
      .collection("departments")
      .find(admin ? {} : { _id: oid(user.departmentId) }, { projection: { name: 1 } })
      .sort({ name: 1 })
      .toArray(),
  ]);
  const term = typeof q === "string" ? q.slice(0, 80).trim().toLowerCase() : "";
  const members = team.filter((p) =>
    [p.name, p.email, p.role, depts.find((d) => String(d._id) === p.departmentId)?.name].some((v) =>
      v?.toLowerCase().includes(term),
    ),
  );
  return (
    <Shell user={user} active="team">
      <Header
        title="Team"
        sub={admin ? "Manage departments and workspace access." : "Your department roster."}
      >
        {admin && (
          <>
            <NewLink secondary href="/team?add=department">
              Department
            </NewLink>
            <NewLink href="/team?add=member">Add member</NewLink>
          </>
        )}
      </Header>
      <Notice notice={notice} />
      {admin && (
        <>
          {add === "department" && (
            <section className="panel editor">
              <div className="panel-top">
                <h2>Add department</h2>
                <a className="link" href="/team">
                  Cancel
                </a>
              </div>
              <form action={addDepartment} className="form-grid">
                <Input name="name" label="Department name" maxLength={60} />
                <button>Create</button>
              </form>
            </section>
          )}
          {add === "member" && (
            <section className="panel editor">
              <div className="panel-top">
                <h2>Add team member or student</h2>
                <a className="link" href="/team">
                  Cancel
                </a>
              </div>
              <form action={addUser} className="form-grid">
                <Input name="name" label="Full name" maxLength={80} />
                <Input name="email" label="Work email" type="email" />
                <Input
                  name="password"
                  label="Temporary password (12+ characters)"
                  type="password"
                  minLength={12}
                  maxLength={128}
                />
                <Select
                  name="departmentId"
                  label="Department"
                  placeholder="Choose department"
                  options={depts.map((x) => ({ value: String(x._id), label: x.name }))}
                />
                <Select
                  name="role"
                  label="Role"
                  options={[
                    { value: "employee", label: "Employee" },
                    { value: "manager", label: "Manager" },
                    { value: "student", label: "Student · tasks and attendance" },
                  ]}
                />
                <button>Create account</button>
                <small>
                  Share the initial password securely. The employee must change it at first login.
                </small>
              </form>
            </section>
          )}
        </>
      )}
      <section className="panel data-list">
        <form className="filters" role="search">
          <label className="searchbox">
            <Icon name="search" size={17} />
            <input
              type="search"
              name="q"
              aria-label="Search team"
              placeholder="Search by name, department or role"
              maxLength={80}
              defaultValue={term}
            />
          </label>
          <button className="quiet">Search</button>
          {term && (
            <a href="/team" className="link">
              Clear
            </a>
          )}
        </form>
        <div className="table-wrap">
          <table className="responsive">
            <thead>
              <tr>
                <th>Member</th>
                <th>Department</th>
                <th>Role</th>
                <th>Access</th>
                {admin && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {members.map((t) => (
                <tr key={String(t._id)}>
                  <td>
                    <div className="identity">
                      <Avatar name={t.name} />
                      <span>
                        <b>{t.name}</b>
                        <small>{t.email}</small>
                      </span>
                    </div>
                  </td>
                  <td data-label="Department">
                    {depts.find((d) => String(d._id) === t.departmentId)?.name || "—"}
                  </td>
                  <td data-label="Role">{labelFor(t.role)}</td>
                  <td data-label="Access">
                    <span className={"status " + (t.active ? "completed" : "not_interested")}>
                      {t.active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  {admin && (
                    <td>
                      {t.active && t.role !== "admin" && (
                        <details>
                          <summary>Manage</summary>
                          <form className="stack" action={deactivateUser}>
                            <input type="hidden" name="id" value={String(t._id)} />
                            <small>Deactivate {t.name} and sign them out?</small>
                            <button className="quiet">Deactivate</button>
                          </form>
                        </details>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pagination">
          {members.length
            ? members.length + (members.length === 1 ? " member" : " members")
            : "No matching members"}
        </div>
      </section>
    </Shell>
  );
}
