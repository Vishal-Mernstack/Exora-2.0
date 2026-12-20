import { preview } from "./operations.js";
import { canManage } from "../lib/policy.mjs";
export function CommandBox({ user, expanded = false }) {
  const manage = canManage(user),
    staff = user.role !== "student";
  const hints = [
    ...(manage
      ? [
          'Assign "Call back new leads" to Priya by tomorrow',
          "Give student Aarav a task: submit the portfolio by tomorrow",
          'Reassign "Submit the portfolio" to student Isha',
        ]
      : []),
    ...(staff
      ? [
          "Send candidate Noor Khan to HR: Please call about the interview",
          "Ask HR to call Noor Khan",
        ]
      : []),
    "Check me in",
    "End my shift",
  ];
  return (
    <section className="panel command-box">
      <div className="panel-top">
        <h2>Command assistant</h2>
        {expanded ? (
          <small className="ai-tag">On this server</small>
        ) : (
          <a className="link" href="/commands">
            See examples →
          </a>
        )}
      </div>
      <form action={preview} className="command-form">
        <label>
          What would you like to do?
          <input
            name="command"
            autoComplete="off"
            required
            minLength={5}
            maxLength={420}
            placeholder={hints[0]}
          />
        </label>
        <button>Review command</button>
      </form>
      <small>Review before saving. Commands use no OpenRouter credits.</small>
      {expanded && (
        <div className="examples">
          <h3>Example commands</h3>
          <ul>
            {hints.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
          {manage && (
            <p>
              Use a full name or work email. Deadlines default to today in India. You can also use
              tomorrow or YYYY-MM-DD. Use Reassign for an existing unfinished task.
            </p>
          )}
          {staff && (
            <p>
              Use the exact lead name or{" "}
              <a href="/referrals" className="link">
                refer a new candidate
              </a>
              .
            </p>
          )}
        </div>
      )}
    </section>
  );
}
