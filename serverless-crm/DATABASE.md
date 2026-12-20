# Exora CRM database guide

Use a dedicated MongoDB database for one organization. Keep development, preview and production databases and credentials separate. Never use the root demo for live records. Nothing in the setup imports its browser storage.

## Collections and runtime privileges

| Collection | Stored fields and constraints | Application database account |
| --- | --- | --- |
| departments | Unique key, display name, creation date and optional versioned role settings with 50 recent changes per role | find, insert, update |
| users | Unique normalized email, salted password hash, active flag, department, role and session version | find, insert, update |
| leads | Contact details, department, owner, status, version and bounded history | find, insert, update |
| tasks | Title, ISO due date, department, owner, status, version and bounded history | find, insert, update |
| commandDrafts | Five-minute single-use action previews, bound to an author, role and account version | find, insert, remove |
| referrals | HR inbox with contact snapshot, sender, version, status and last 50 messages | find, insert, update |
| attendance | Unique person and IST date, server timestamps, status and last 50 changes | find, insert, update |
| sessions | Token digest, user ID, session version, expiry | find, insert, remove |
| limits | Hashed bucket identifier, counter, expiry | find, insert, update |
| summaries | Scope and counts digest, optional JSON action IDs, expiry | find, insert, update, remove |
| audit | Time, actor, administrative event type and target ID | insert |

Use a collection-specific custom role where available. The table lists MongoDB actions for the runtime identity. Grant the setup identity separate schema and index management privileges on this database only. Keep accounts with collection deletion, validator bypass or administrative privileges away from the running application. A broad readWrite role is less restrictive than the table. MongoDB roles operate on collections. The app enforces employee ownership and manager department filters on every record query and update.

A user references a department. Leads and tasks reference both the responsible user and department. Sessions reference the user and its current authentication version. The application checks relationships and active assignees. MongoDB shape validation alone cannot enforce cross-collection relationships. An employee sees records matching both owner and department. An admin sees the organization. A manager sees their department. Deactivation invalidates sessions. Lead reassignment resets the status and records the transfer.

## Provision or upgrade

1. Create a backup and test the upgrade on a separate database. Configure trusted network access, verified TLS and a dedicated database name. Production connections require TLS. Local development can use loopback without TLS.
2. Set the application account in `MONGODB_URI` and the database in `MONGODB_DB`. Use a temporary local-only `MONGODB_SETUP_URI` for the setup account on the same cluster. If omitted, setup uses `MONGODB_URI`. For a first install, set both bootstrap variables in a private local environment file. Never deploy the privileged setup URI or bootstrap values.
3. Run `npm ci` and then `npm run setup` from this directory, during a maintenance window for existing installations. Setup preflights all eleven collections before schema writes. The previous user, task, department and command draft validators are upgraded only on an exact match. It stops on incompatible records or a different custom validator. Inspect and migrate those records privately. Do not disable validation to get past a failure.
4. Setup creates missing collections, installs strict validators, indexes and six starter departments, and creates the first administrator only when needed. Collection changes are sequential. After an interrupted run, resolve the reported issue and rerun setup. This operation does not drop collections or rewrite existing customer records.
5. Remove privileged credentials from the local environment and revoke temporary database access. Sign in, rotate the administrator password and test separate manager and employee accounts before using real records.

The student role permits personal tasks and attendance only. HR conversations have a separate access rule. Review [the operating guide](OPERATIONS.md) before assigning Human Resources membership. The setup indexes enforce one attendance record per person per day and one open referral per sender and saved lead.

## Retention and launch checks

The application enforces expiration on reads even before the TTL monitor removes old documents. Sessions last eight hours. AI entries retain only selected action IDs for 15 minutes under a hashed scope key. A 30-second lease prevents duplicate concurrent generation. Counter documents expire after two fixed windows. The newest 100 history entries stay on each work record. The last ten are visible to managers and admins. User administration audit writes are separate from account changes. This is not an immutable compliance log.

Set an organizational retention policy for personal data and audits. Test backup restoration, lost administrator recovery, MFA, offboarding, database permissions and concurrent edits before launch. Benchmark with realistic traffic before inviting 100–200 staff. No hosting plan or backup service is provisioned by this repository.

## Validation references

- [MongoDB schema validation](https://www.mongodb.com/docs/manual/core/schema-validation/specify-json-schema/)
- [MongoDB TTL indexes](https://www.mongodb.com/docs/manual/core/index-ttl/)
- [Atlas database users](https://www.mongodb.com/docs/atlas/security-add-mongodb-users/)
- [MongoDB driver TLS configuration](https://www.mongodb.com/docs/drivers/node/current/security/tls/)
