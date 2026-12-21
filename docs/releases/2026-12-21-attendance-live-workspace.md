# Attendance Live Workspace

Date: 2026-12-21

## Summary
- Added an organization-timezone-aware live attendance roster for active employees.
- Added search, status filtering, include-unscheduled control, and client-side page navigation.
- Added Live attendance, Records, and Reviews tabs in the Attendance workspace.
- Consolidated the legacy Attendance Reviews navigation route into the Attendance workspace while preserving existing review workflows and historical attendance records.

## Validation
- Pull request #32 CI run #423 passed: unit tests, TypeScript typecheck, lint, and production build.
- TypeScript fixes: typed the shift lookup as a shift document and routed the review action to the workspace Reviews tab.

## Operational notes
- Live roster is operational presence data and does not alter payroll calculations.
- Attendance backend query changes require a separate Convex deployment; Vercel deployment alone does not publish Convex functions.
- Production release authorized by the project owner.
