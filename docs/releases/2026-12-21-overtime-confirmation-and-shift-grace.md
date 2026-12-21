# Release: Overtime confirmation and shift grace rules

Date: 2026-12-21

## Changes

- Keep automatically detected overtime requests out of the admin review queue until the employee confirms them.
- When an employee declines an overtime request, close it as declined and retain the record and audit event without notifying management or adding it to the admin review queue.
- Apply the scheduled-shift grace rule when both check-in and check-out are within 10 minutes of their scheduled boundaries: pay the scheduled shift, apply the fixed 30-minute deduction for shifts of at least 8 hours, and do not create an overtime request.
- Use the normal attendance and payroll calculation when either punch is outside the grace boundary.

## Verification

GitHub Actions CI run #396 passed unit tests, typecheck, lint, and production build before this release commit.
