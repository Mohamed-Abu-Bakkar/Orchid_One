# Attendance grace and overtime calculation

- Decouple arrival grace eligibility from checkout overtime detection.
- Employees arriving within the inclusive ±10-minute grace window and working through the checkout grace boundary receive the full scheduled shift payable time, even when checkout is later.
- Checkout more than 10 minutes after scheduled shift end triggers an overtime request for the entire verified late duration; the 10-minute window is a trigger threshold, not deducted from overtime duration.
- Employees arriving more than 10 minutes late receive actual verified work within the scheduled shift.
- Employees checking out more than 10 minutes early receive actual verified work within the scheduled shift.
- Preserve the automatic 30-minute break deduction for scheduled shifts of at least eight hours.
- Align attendance-day and hourly payroll regular-minute calculations and add regression tests for grace boundaries, late checkout, early checkout, and break handling.

Verification: PR #34 CI passed unit tests, TypeScript, lint, and production build. Production release authorized by the project owner.