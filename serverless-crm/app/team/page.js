import { requireUser } from "../../lib/server/auth.js";
import { db, oid } from "../../lib/server/db.js";
import { redirect } from "next/navigation";
import { addDepartment, addUser, deactivateUser } from "../actions.js";
import { Shell, Header, Notice, Input, Select } from "../ui.js";
export const dynamic = "force-dynamic";
export default async function Team({ searchParams }) {
  const user = await requireUser();
  if (!["admin", "manager"].includes(user.role)) redirect("/dashboard");
  const { notice } = await searchParams,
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
  return (
    <Shell user={user} active="team">
      <Header
        title="Team"
        sub={admin ? "Manage departments and workspace access." : "Your department roster."}
      />
      <Notice notice={notice} />
      {admin && (
        <div className="two-cols">
          <details className="panel">
            <summary>Add department</summary>
            <form action={addDepartment} className="stack">
              <Input name="name" label="Department name" maxLength={60} />
              <button>Create</button>
            </form>
          </details>
          <details className="panel">
            <summary>Add team member or student</summary>
            <form action={addUser} className="stack">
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
          </details>
        </div>
      )}
      <section className="panel table-wrap">
        <table>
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
            {team.map((t) => (
              <tr key={String(t._id)}>
                <td>
                  <b>{t.name}</b>
                  <small>{t.email}</small>
                </td>
                <td>{depts.find((d) => String(d._id) === t.departmentId)?.name || "—"}</td>
                <td>{t.role}</td>
                <td>
                  <span className={"status " + (t.active ? "completed" : "not_interested")}>
                    {t.active ? "Active" : "Inactive"}
                  </span>
                </td>
                {admin && (
                  <td>
                    {t.active && t.role !== "admin" && (
                      <form action={deactivateUser}>
                        <input type="hidden" name="id" value={String(t._id)} />
                        <button className="quiet">Deactivate</button>
                      </form>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </Shell>
  );
}
