# Unified Workforce Operations

- Replaced the separate Hourly Workforce and Overtime tabs with one Workforce Operations workspace.
- Embedded overtime requests and the existing approval workflow below hourly employee-day records.
- Preserved employee confirmation, supervisor recommendation, Admin/Super Admin final decision, audit history, notifications and approval validations.
- Routed legacy hourly and overtime navigation IDs to the unified workspace.

Verification: PR #36 CI run #436 passed unit tests, TypeScript typecheck, lint and production build. Production deployment authorized by the project owner.

No Convex backend code or schema was changed in this release; the change is frontend composition only.