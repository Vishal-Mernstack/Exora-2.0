import { redirect } from "next/navigation";
import { requireUser } from "../../lib/server/auth.js";
import { db, oid } from "../../lib/server/db.js";
import { scope } from "../../lib/policy.mjs";
import { referralAccess, stages } from "../../lib/server/referrals.js";
import { preview, reply } from "../operations.js";
import { Shell, Header, Notice, Input, Select, State, PageNav, pageNumber } from "../ui.js";
export const dynamic = "force-dynamic";
export default async function Referrals({ searchParams }) {
  const user = await requireUser();
  if (user.role === "student") redirect("/tasks");
  const q = await searchParams,
    d = await db(),
    page = pageNumber(q.page);
  const { review, filter } = await referralAccess(d, user);
  const active = q.view !== "closed";
  const [rows, lead] = await Promise.all([
    d
      .collection("referrals")
      .find({ ...filter, active }, { projection: { messages: { $slice: -50 } }, maxTimeMS: 2200 })
      .sort({ updatedAt: -1, _id: -1 })
      .skip((page - 1) * 15)
      .limit(16)
      .toArray(),
    typeof q.lead === "string" && /^[a-f0-9]{24}$/.test(q.lead)
      ? d
          .collection("leads")
          .findOne(
            { _id: oid(q.lead), ...scope(user) },
            { projection: { name: 1, phone: 1, email: 1, version: 1 } },
          )
      : null,
  ]);
  return (
    <Shell user={user} active="referrals">
      <Header
        title={review ? "HR inbox" : "My HR referrals"}
        sub="Share a candidate with Human Resources and follow up in the same conversation."
      />
      <Notice notice={q.lead && !lead ? "lead" : q.notice} />
      <details className="panel" open={!!lead}>
        <summary>{lead ? "Refer " + lead.name + " to HR" : "Refer a new candidate"}</summary>
        <form action={preview} className="form-grid">
          <input type="hidden" name="source" value={lead ? "lead" : "candidate"} />
          {lead ? (
            <div>
              <b>{lead.name}</b>
              <small>
                {lead.phone} {lead.email}
              </small>
              <input type="hidden" name="id" value={String(lead._id)} />
              <input type="hidden" name="version" value={lead.version} />
            </div>
          ) : (
            <>
              <Input name="name" label="Candidate name" maxLength={120} />
              <Input name="phone" label="Phone" required={false} maxLength={30} />
              <Input name="email" label="Email" type="email" required={false} maxLength={254} />
            </>
          )}
          <Input name="note" label="Message to HR" maxLength={300} />
          <button>Review referral</button>
        </form>
        <p className="muted">
          Include a phone number or email for a new candidate. Share only authorized contact
          details. To use a saved record, choose Refer to HR in{" "}
          <a className="link" href="/leads">
            Leads
          </a>
          .
        </p>
      </details>
      <div className="tabs">
        <a href="/referrals" aria-current={active ? "page" : undefined}>
          Open
        </a>
        <a href="/referrals?view=closed" aria-current={!active ? "page" : undefined}>
          Closed
        </a>
      </div>
      {rows.slice(0, 15).map((row) => (
        <article key={String(row._id)} className="panel conversation">
          <div className="panel-top">
            <h2>{row.name}</h2>
            <State status={row.status} />
          </div>
          <small>
            {[row.phone, row.email].filter(Boolean).join(" · ")} · Referred by {row.sender}
          </small>
          <details open={row.messages.length < 3}>
            <summary>Conversation · {row.messages.length} recent</summary>
            {row.messages.map((message, i) => (
              <div className="message" key={i}>
                <small>
                  <b>{message.author}</b> ·{" "}
                  {message.at.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST ·{" "}
                  {message.status.replaceAll("_", " ")}
                </small>
                <p>{message.text}</p>
              </div>
            ))}
          </details>
          {row.messages.length >= 3 && (
            <p>
              Latest from {row.messages.at(-1).author} · {row.messages.at(-1).text}
            </p>
          )}
          {row.active && (
            <form action={reply} className="command-form">
              <input type="hidden" name="id" value={String(row._id)} />
              <input type="hidden" name="version" value={row.version} />
              <Input name="note" label="Reply to conversation" maxLength={300} />
              {review && (
                <Select
                  label="HR status"
                  name="status"
                  options={stages.map((s) => ({ value: s, label: s.replaceAll("_", " ") }))}
                  defaultValue={row.status}
                />
              )}
              <button>Post update</button>
            </form>
          )}
        </article>
      ))}
      {!rows.length && (
        <section className="panel empty">No {active ? "open" : "closed"} referrals here.</section>
      )}
      <PageNav
        path="/referrals"
        query={active ? "" : "&view=closed"}
        page={page}
        hasNext={rows.length > 15}
      />
    </Shell>
  );
}
