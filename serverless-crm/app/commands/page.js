import { requireUser } from "../../lib/server/auth.js";
import { db } from "../../lib/server/db.js";
import { readDraft } from "../../lib/server/workflows.js";
import { decide } from "../operations.js";
import { Shell, Header, Notice } from "../ui.js";
import { CommandBox } from "../command-box.js";
export const dynamic = "force-dynamic";

const titles = {
  assign: "Assign a new task",
  transfer: "Reassign a task",
  refer: "Share a candidate with HR",
  newCandidate: "Share a new candidate with HR",
  in: "Check in",
  out: "Check out",
};
export default async function Commands({ searchParams }) {
  const user = await requireUser(),
    q = await searchParams;
  const draft =
    typeof q.preview === "string" && /^[a-f0-9]{24}$/.test(q.preview)
      ? await readDraft(await db(), user, q.preview)
      : null;
  const plan = draft?.plan;
  return (
    <Shell user={user} active="commands">
      <Header
        title={plan ? "Review action" : "Commands"}
        sub={
          plan
            ? "Check these details before confirming. This preview expires after five minutes."
            : "Enter one request at a time. Only actions your role allows can be saved."
        }
      />
      <Notice notice={q.preview && !draft ? "expired" : q.notice} />
      {plan ? (
        <section className="panel review-card">
          <small className="ai-tag">Awaiting confirmation</small>
          <h2>{titles[plan.kind]}</h2>
          <dl>
            {plan.ownerId && (
              <>
                <dt>Task</dt>
                <dd>{plan.title}</dd>
                {plan.fromOwner && (
                  <>
                    <dt>Current owner</dt>
                    <dd>{plan.fromOwner}</dd>
                  </>
                )}
                <dt>Assign to</dt>
                <dd>
                  {plan.owner} · {plan.ownerRole}
                  <small>{plan.ownerEmail}</small>
                </dd>
                <dt>Due date</dt>
                <dd>{plan.dueDate} · IST</dd>
              </>
            )}
            {plan.hrDepartmentId && (
              <>
                <dt>Recipient</dt>
                <dd>Human Resources inbox and administrators</dd>
                <dt>Candidate</dt>
                <dd>{plan.name}</dd>
                <dt>Shared contact</dt>
                <dd>
                  {[plan.phone, plan.email].filter(Boolean).join(" · ") ||
                    "No phone or email on file"}
                </dd>
                <dt>Message</dt>
                <dd>{plan.note}</dd>
              </>
            )}
            {plan.day && (
              <>
                <dt>Account</dt>
                <dd>{user.name}</dd>
                <dt>Attendance</dt>
                <dd>{plan.day} · IST at confirmation time</dd>
              </>
            )}
          </dl>
          <form action={decide} className="inline-form">
            <input type="hidden" name="id" value={q.preview} />
            <button name="decision" value="confirm">
              Confirm action
            </button>
            <button className="quiet" name="decision" value="cancel">
              Cancel
            </button>
          </form>
        </section>
      ) : (
        <CommandBox user={user} expanded />
      )}
    </Shell>
  );
}
