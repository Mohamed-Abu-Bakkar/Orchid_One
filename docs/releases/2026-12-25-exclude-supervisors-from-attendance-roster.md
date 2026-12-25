# Supervisor attendance roster exclusion

- Exclude employee profiles linked to supervisor accounts from the Live Attendance roster because supervisors do not use the employee check-in/check-out workflow.
- Keep ordinary employee attendance classification unchanged.
- Preserve organization scoping and existing Admin/Super Admin access.

Verification: PR #35 CI passed unit tests, TypeScript, lint, and production build. Production deployment authorized by the project owner.

Convex backend change: `convex/attendance.ts`. A Convex deployment is required separately from the Vercel frontend deployment.