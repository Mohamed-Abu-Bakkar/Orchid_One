# Workforce Operations and pagination release

## Changes
- Consolidated Hourly Workforce and Overtime under one Workforce Operations workspace with internal tabs.
- Added an unresolved management-stage overtime badge. Employee confirmation, expired, and employee-declined audit records remain excluded.
- Added server-side page slicing for hourly employee-day rows after complete attendance-session grouping. Summary totals cover the entire selected date range.
- Added cursor pagination to the overtime admin query, retaining date/status filtering and the existing employee-confirmation and management decision workflow.
- Added page sizes of 10, 25, and 50.

## Verification
- CI run #418 passed unit tests, TypeScript typecheck, lint, and production build.
- Hourly Workforce retains the existing 31-day date range and 5,000-event query safety limit. Pagination reduces returned rows but does not eliminate the bounded source scan; a materialized employee-day summary index remains a future scalability improvement.

## Deployment
- Production deployment authorized by the project owner on 2026-12-21.
