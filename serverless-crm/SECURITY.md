# Security controls and rollout

Scope covers the Next.js CRM in this directory. The repository root demo is a separate application. The [OWASP Top 10 for 2025](https://owasp.org/Top10/2025/) is a risk checklist. Use the following controls and deployment checks together.

| Risk area | Application controls | Operator checks |
| --- | --- | --- |
| A01 Access control | Sessions reload the active account, department and registered features. Role ceilings, owner filters and HR inbox rules apply on reads and writes. Panels check before fetching. POST requires a matching origin. | Test direct links, changed permissions and pending confirmations for each role. Restrict Human Resources membership. |
| A02 Configuration | Production HTTPS cookies, HSTS, per-request CSP, limited frames, no-store headers and no public source maps. Setup preflights validators. | Set the correct Vercel root. Require HTTPS and keep original Host and Origin headers at the trusted proxy. Restrict MongoDB network access and privileges. |
| A03 Software supply chain | Pinned packages, lockfile integrity and registry tests, clean CI installs and high-severity dependency audit. | Review dependency and workflow changes before running them. Enable branch protection and update alerts. Integrity checks cannot guarantee a package is safe. |
| A04 Cryptography | Verified MongoDB TLS outside loopback development, salted scrypt passwords, random session secrets and hashed session lookup. | Verify encryption of stored data and backups at the hosting provider. Rotate secrets through the deployment environment. |
| A05 Injection | Fixed database operations with validated IDs, versions and enums. Search escapes patterns. React renders text. The provider cannot supply markup, queries or executable actions. | Keep rich text and dynamic query operators out of input handling. Test any new fields and projection rules. |
| A06 Design | Explicit confirmation for commands, read-only AI, aggregate-only prompts, bounded reads, shared provider spending limits and write throttles. | Set quotas, restrict preview environments and review data sharing. Load test against representative synthetic records. |
| A07 Authentication | Account and IP throttles, forced initial rotation, session replacement on sign-in, eight-hour expiry and invalidation on password change or deactivation. | Enable MFA through an identity layer and plan recovery. Built-in sign-in remains password-only. Configure edge rate limits. |
| A08 Data integrity | Strict schemas, optimistic versions, atomic settings history, single-use drafts and provider response validation. | Run setup on a backup copy first. Practice restore and protect administrative access. Account audits are separate writes. |
| A09 Logging and alerts | Structured authentication, denial, configuration and failure events use fixed codes and pseudonymous actor references. Settings retain the newest 50 events per role. | Route protected logs centrally. Alert on denial spikes, failed logins, permission changes and repeated outages. Configure retention and redact proxy URLs. External alerts and immutable retention require operator setup. |
| A10 Exceptional conditions | Invalid policies fail closed. Unavailable panels fail independently. Provider calls time out, response sizes are bounded and invalid rankings fall back locally. | Rehearse provider, panel and database outages. A shared database outage can still affect the whole CRM. |

## Release verification

1. Follow [DATABASE.md](DATABASE.md) for backup, schema preflight and runtime grants. Never expose setup credentials in production.
2. Run the tests, production build and HTTP smoke checks in [README.md](README.md). CI exercises authorization, concurrency and schema changes in a disposable database.
3. Confirm access changes in an already signed-in session. Verify HR, department and personal boundaries with separate synthetic accounts. Review sensitive exports, logs and backup controls before using real data.
4. Recheck HTTPS, cookies, monitoring, dependency alerts and account recovery in the deployed environment. Arrange independent review before processing sensitive production records.

