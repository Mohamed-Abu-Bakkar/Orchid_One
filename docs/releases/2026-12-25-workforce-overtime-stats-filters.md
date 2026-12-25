# Workforce overtime statistics and filters

- Add date-range-wide overtime summary metrics: awaiting supervisor, awaiting admin, approved overtime minutes, and rejected request count.
- Exclude total overtime requested from the summary cards as requested.
- Add server-side workforce filters for all records, overtime only, awaiting supervisor, awaiting admin, approved, rejected, and no overtime.
- Apply filtering before pagination; summary metrics remain based on the full selected date range.

Verification: CI run #444 passed unit tests, TypeScript typecheck, lint, and production build. Production deployment authorized by the project owner.

Backend query change in `convex/wages.ts`; Convex deployment is separate from Vercel and must be verified independently.