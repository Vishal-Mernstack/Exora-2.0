# Commands, HR referrals and attendance

## Enable the upgrade

Use the serverless-crm directory. Follow [the database upgrade guide](DATABASE.md) before enabling the new workflows. Back up the intended database and test on a copy, then run `npm ci` and `npm run setup` with a temporary setup identity. Setup adds three collections, upgrades the original user and task validators, and installs the indexes used to prevent duplicate records. Give the runtime account the listed permissions on the new collections. No extra AI key or worker is required.

1. In Team, an administrator creates a student account in the department responsible for the student's tasks. Managers can assign work within their department. Administrators can assign across departments.
2. Create or check the staff accounts in the seeded **Human Resources** department. This department is the shared HR inbox. Only assign trusted HR staff here. Administrators and non-student members of this department with HR referrals enabled can review every referral.
3. Sign in with each new account and replace the temporary password. Test with synthetic data first.

## Try a command

Open Dashboard or Assistant, type a single English request and select **Review command**. Check the proposed change, then confirm or cancel. Substitute existing account names or work emails and real task titles.

| Example | Result after confirmation |
| --- | --- |
| Assign "Review callbacks" to Priya by tomorrow | A new open task for Priya |
| Give student Aarav a task: Submit the portfolio by tomorrow | A task for an active student |
| Reassign "Submit the portfolio" to student Isha | Transfer an unfinished task, preserving status and due date |
| Send candidate Noor Khan to HR: Call about the interview | A referral from a lead the sender can access |
| Ask HR to call Noor Khan | The same handoff with a standard request |
| Check me in | Save my own start time |
| End my shift | Save my own end time |

A local nearest-neighbour text classifier recognizes the supported intents. A constrained parser extracts the fields. No command text or contact data goes to OpenRouter. Existing cloud priorities are separate. This assistant handles specific English commands. Use the forms for unsupported wording. Deadlines use today, tomorrow or YYYY-MM-DD in India. The default is today. Use exact names and titles, with an email to distinguish duplicate names or Edit in Tasks to distinguish duplicate titles.

A preview stores only the proposed fields for five minutes. Confirmation consumes it once for the signed-in author, role, department and account version. The server checks permissions, recipients and source records again. If a request fails, inspect the destination before making a new preview. The account limit is 40 operations per minute for the command, referral and attendance forms.

## HR conversations

Select **Edit → Refer to HR** in Leads, or use **HR referrals → Refer a candidate** with an email or phone. Confirm the name, contact fields and message. The referral is a separate snapshot. Lead ownership stays unchanged. The original sender keeps access to their thread after a lead transfer. Other staff outside HR cannot view it unless they are administrators. Avoid including unnecessary sensitive information.

The sender can post updates. HR staff and admins can reply, mark contacted, schedule status or close the conversation. Select Closed to review completed conversations. The newest 50 entries are retained per conversation. This is an internal inbox. It does not deliver email, WhatsApp, phone calls or calendar invitations. Refresh to see new replies.

## Attendance

All active accounts can check themselves in and out from Attendance or through a confirmed command. The server records one shift per India calendar day. Check out before midnight. No overnight shifts or edits to recorded punches are supported. Duration is elapsed time, with no payroll or break calculations.

The date filter shows the register for the active roster on or after each account's creation day. An unmarked day stays unmarked until verified. Admins can mark leave or absence for others. Managers can do this for employees and students in their own department. A reason is required. Use Unmarked to correct a leave or absence entry. Personal history shows the last 30 recorded days. Students can access their own tasks and attendance only.

## Verify before rollout

Run `npm test`, `npm run build` and `npm run smoke`. The GitHub workflow also exercises a disposable MongoDB instance, including races on a single preview, attendance uniqueness, account deactivation and handoff access. Test your own database upgrade and access policies separately.
