# Hourly Workforce — automatic payable-hour calculation

## Calculation rules
- Regular payable minutes are calculated from complete, verified attendance events for active hourly employees.
- Employee-facing break controls are removed. A fixed 30-minute break is deducted for scheduled shifts of 8 hours or more; shifts shorter than 8 hours have no automatic break deduction. Legacy break events remain in the audit history and do not cause a second deduction.
- When a valid shift is assigned, regular time is clipped to the configured shift start and end. If check-in and check-out are both within 10 minutes of their scheduled boundaries, the full scheduled shift is payable less the applicable fixed break deduction. Otherwise, verified time inside the shift window is payable; work outside the scheduled shift is not regular time.
- Both physical check-in and check-out are validated server-side against the employee’s assigned workplace geofence. Remote locations remain GPS-free.
- When no shift is assigned, verified attendance less breaks is treated as regular time. This fallback should be revisited if Orchid Flowers adopts mandatory shifts for all hourly roles.
- Regular payable hours and earnings are calculated automatically. Supervisor or admin approval is not required; the calculated result remains reviewable.
- Overtime remains separate. Only overtime requests with status `approved` contribute to approved overtime minutes and earnings.
- Payroll generation, approval, locking and payment remain separate workflows. This view is not a payslip or payment record.

## Exception handling
Regular payable minutes are withheld for the affected employee/date when any of these conditions apply:
- `PUNCH_REVIEW_PENDING`: attendance event is awaiting review.
- `PUNCH_REJECTED`: one or more attendance events were rejected.
- `INCOMPLETE_PUNCHES` / `INVALID_ATTENDANCE_SEQUENCE`: missing, overlapping or out-of-order check-in, check-out or break events.
- `MULTIPLE_SHIFTS`: more than one shift assignment exists for the same employee/date.
- `INVALID_SHIFT`: the assigned shift is missing, inactive or belongs to another organization.
- `INVALID_SHIFT`: shift times are invalid or the assigned shift is unavailable.
- Overnight shifts are supported. A system-generated checkout is written at the following organization-local midnight if the session remains open after the scheduled shift end.
- `UNVERIFIED_ATTENDANCE`: physical attendance lacks an approved review or passed geofence evidence. Admin-created historical corrections are accepted as audited evidence.
- `HOURLY_RATE_MISSING`: no effective hourly wage rate exists for that work date.

The UI displays the exception code and a plain-language explanation. It directs the reviewer to Attendance Reviews, Shifts & Schedules, or Wage Management as applicable. No partial aggregate is displayed when the attendance query exceeds its safe result limit.

## Role boundaries
- Supervisor, Admin and Superadmin can view the organization-level hourly workforce register, subject to the backend role check.
- Supervisor attendance review actions remain governed by the existing attendance-review workflow. The hourly page does not expose final decision or wage-configuration controls.
- Admin and Superadmin retain final attendance decisions and wage configuration according to existing server-side authorization.
- UI visibility is not a security boundary; every protected operation must continue to enforce authorization in Convex.

## Current attendance correction integration
- Historical open-session corrections are appended as system-generated attendance events by the existing Attendance Review workflow.
- Original punch events remain unchanged and correction metadata remains available for audit.
- System-generated correction and midnight checkout events are treated as verified only because they are created by authorized internal mutations with an audit reason.
- A system-generated midnight checkout never creates an overtime request or overtime eligibility. Payroll still counts verified time within the scheduled shift window.
- Pending review blockers must be resolved before a session correction is accepted.

## Historical and payroll data
- Existing `hourlyWageReviews` records remain available for audit/history compatibility but no longer determine the regular payable-hour figure shown here.
- Existing approved or locked payroll snapshots are not rewritten by this query.
- The calculated view is a live operational estimate; payroll records are generated from the same verified attendance and shift rules. Payroll-period approval and locking remain separate controls for final payroll publication.
