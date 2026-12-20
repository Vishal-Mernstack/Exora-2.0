import { allowed } from "../lib/features.mjs";
import { preview } from "./operations.js";
import { canManage } from "../lib/policy.mjs";
import { Icon } from "./icons.js";
export function CommandBox({ user, expanded = false, example }) {
  const manage = canManage(user) && allowed(user, "tasks"),
    staff = allowed(user, "referrals") && allowed(user, "leads");
  const hints = [
    ...(manage
      ? [
          ["Assign a task", 'Assign "Prepare the weekly report" to Priya by tomorrow'],
          ["Assign to a student", "Give student Aarav a task: submit the portfolio by tomorrow"],
          ["Transfer a task", 'Reassign "Submit the portfolio" to student Isha'],
        ]
      : []),
    ...(staff
      ? [
          ["Refer a candidate", "Send candidate Noor Khan to HR: Please call about the interview"],
          ["Request a call", "Ask HR to call Noor Khan"],
        ]
      : []),
    ...(allowed(user, "attendance")
      ? [
          ["Start attendance", "Check me in"],
          ["Finish attendance", "End my shift"],
        ]
      : []),
  ];
  if (!hints.length)
    return <p className="panel">No commands are available for your enabled features.</p>;
  const value =
    typeof example === "string" && /^[0-6]$/.test(example) ? hints[Number(example)]?.[1] : "";
  return (
    <section className="panel command-box">
      <div className="panel-top">
        <h2>
          <Icon name="commands" />
          Command assistant
        </h2>
        {!expanded && (
          <a className="link" href="/commands">
            See examples <Icon name="arrow" size={15} />
          </a>
        )}
      </div>
      <form action={preview} className="command-form">
        <label>
          <span className="sr-only">What would you like to do?</span>
          <input
            name="command"
            defaultValue={value || ""}
            autoComplete="off"
            required
            minLength={5}
            maxLength={420}
            placeholder={hints[0][1]}
          />
        </label>
        <button>Review command</button>
      </form>
      {expanded && (
        <>
          <small>Use one request at a time. Nothing changes until you confirm.</small>
          <div className="examples">
            <h3>Start with an example</h3>
            <div>
              {hints.map(([title, h], i) => (
                <a key={h} href={"/commands?example=" + i}>
                  <b>{title}</b>
                  <small>{h}</small>
                  <Icon name="arrow" size={15} />
                </a>
              ))}
            </div>
            {manage && (
              <p>
                Replace the example names with a full name or work email. Deadlines default to today
                in India. You can use tomorrow or YYYY-MM-DD.
              </p>
            )}
            {staff && (
              <p>
                For referrals, use the exact lead name or{" "}
                <a href="/referrals?new=1" className="link">
                  add a new candidate
                </a>
                .
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
