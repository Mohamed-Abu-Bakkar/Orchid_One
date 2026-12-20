# Hourly paid leave wages

## Business rule

Approved leave requests for a leave type configured as paid create a separate wage earning for hourly employees when a shift is scheduled on the leave date.

The calculation runs automatically when a payroll period is generated. It does not create attendance events or attendance-day records, and it does not add leave minutes to worked/payable attendance minutes. The earning remains part of the draft wage record for normal payroll review and approval.

## Calculation

- Full-day leave: scheduled shift duration minus configured shift break minutes.
- First-half or second-half leave: half of the scheduled paid shift minutes.
- Overnight shifts are supported.
- The effective hourly wage rate for the leave date is used.
- Paid leave minutes are capped by the scheduled paid shift minutes remaining after verified regular attendance and any other paid leave selection on that date.
- A date without an assigned or default shift produces no paid-leave earning.
- A missing/invalid effective hourly rate or invalid configured shift causes payroll generation to fail rather than silently underpay.

Amounts are rounded to the nearest paise using the same payroll rounding helper.

## Review and audit

Paid leave is represented as a distinct earning line and as `paidLeaveLines` in the calculation snapshot. The snapshot retains the leave request ID, leave type, date, portion, shift ID, minutes, rate and amount. Worked minutes remain unchanged. Existing wage-period review, approval, publication and locking controls remain unchanged.

Previously approved/locked payroll snapshots are not rewritten. Regenerate a draft period to calculate this rule for new payroll records.

## Test coverage

The payroll calculation unit tests cover full and half-day leave, overnight shifts, configured breaks, overlap caps, and invalid shift data.
