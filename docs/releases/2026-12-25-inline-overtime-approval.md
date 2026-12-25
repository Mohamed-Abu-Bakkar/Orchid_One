# Inline overtime approval in Workforce Operations

- Attach eligible overtime requests to matching hourly employee-day records.
- Show overtime request duration, status and approval controls in the same workforce table row.
- Preserve employee confirmation, supervisor recommendation and Admin/Super Admin final decision.
- Validate approved minutes and preserve existing audit history and payroll calculation boundaries.
- Remove the separate overtime review section from the unified workspace.

Verification: CI run #442 passed unit tests, TypeScript typecheck, lint and production build. Production release authorized by the project owner.

Backend changes: `convex/wages.ts` exposes eligible overtime requests in hourly rows; existing overtime mutations are reused. Convex deployment is separate from Vercel and must be verified independently.