# Orchid One Attendance Management

## Scope implemented

The admin Attendance page reads attendance records from the organization's Convex deployment. It does not seed or synthesize attendance data.

- Date-range register, limited to 31 calendar days per request.
- Optional employee filter and text search.
- Employee/day grouping based on the organization's configured timezone.
- Existing persisted `attendanceDays` summaries are included, including their stored status, payable minutes, break minutes and correction note. These are displayed as stored; this module does not recalculate them.
- Actual check-in, check-out, break-start and break-end event history, including system-generated correction markers and audit reasons.
- First recorded check-in and last recorded check-out timestamps.
- Scheduled date-specific shifts where present.
- Geofence pass/fail and pending/rejected review counts.
- Existing geofence exception review workflow remains available separately.
- CSV export of the currently filtered register.
- Organization-scoped access restricted to supervisors and superadmins.
- Results are capped at 5,000 events per request; the UI warns when the cap is reached.

## Data integrity

- `attendanceEvents` remains the immutable source event stream for this view.
- The register does not create attendance rows or fill missing days. It combines existing `attendanceEvents` and `attendanceDays` records only.
- A day without a recorded event is not displayed as absent.
- A failed geofence event remains visible as an exception; it is not silently discarded.
- Existing review decisions are reflected in the register.
- The employee portal uses the existing GPS punch mutation, shows all assigned shifts for the day, excludes pending/rejected punches from its elapsed-time display, and applies the punch-blocking rules documented below.
- Employee check-in and check-out are separate side-by-side actions. Check-in is enabled when no session is active; check-out becomes enabled after an accepted check-in and remains disabled while a break is open or a punch is pending review.
- Employees may take one break per organization workday. They can end the active break to resume work, but once ended, another break cannot be started that day. The backend enforces this rule as well as the UI. There is no pause action; an active break is ended explicitly before work resumes or checkout is allowed.
- Break time is accumulated from each completed break interval and the currently open interval; working-time display excludes those intervals.
- The register uses server-received timestamps and the organization's configured timezone for day grouping.

## Deliberately not calculated yet

The agreement includes late-entry monitoring, early-logout tracking, working-hour calculation and overtime-hour calculation. These require approved business rules that are not encoded in the current data model/configuration. The Attendance page therefore displays actual timestamps and scheduled shifts but does not infer late/early status, payable hours, break deductions, overtime, or absence.

Before enabling those calculations, confirm:
1. Late-entry grace period (minutes) and whether it differs by shift/location.
2. Early-logout tolerance and whether supervisor approval can override it.
3. Whether working time is first check-in to last check-out or accumulated intervals, and how multiple shifts are handled.
4. Whether breaks are employee-recorded start/end events, manually adjusted by HR, or both; whether any break is automatically deducted.
5. Overtime eligibility, rounding, approval, and rate rules. Do not derive overtime from wage settings without an approved rule.

## QA checklist

- Empty organization: show zero KPI values and an empty state; no rows are inserted.
- Existing punches: group by employee and organization-local date.
- Employee filter: return only the selected employee's events.
- Date range: include the complete local first/last days, including timezone offset.
- Invalid or reversed date range: reject without querying.
- More than 31 days: reject with a clear range limit.
- More than 5,000 events: show the truncation warning and allow narrower filters.
- Check-in/check-out/break events: display in chronological event history.
- Employee portal: check-in is enabled before a session; check-out is enabled only after accepted check-in and disabled during an active break.
- Single break: allow one break-start/break-end pair per organization workday, reject another break-start after the break has ended, and allow ending the active break.
- Break completion: once ended, the break action remains disabled for the rest of that workday; no pause control is exposed.
- Geofence failures: remain visible with review state and accuracy.
- Cross-organization employee IDs: reject.
- Supervisor and superadmin: may view the organization register; employee role cannot.
- CSV: exports the currently filtered rows and uses proper CSV quoting.
- Persisted `attendanceDays` with no punch events: still appear as a stored daily summary.

## Open-session blocker review and correction

- The Attendance page exposes the same punch blockers used by `recordPunch`: pending review events from the current organization-local workday and active employees whose latest non-rejected event before the current day is not a checkout.
- A pending event from an earlier workday remains in the review queue but does not block a new-day punch once that previous session has a checkout.
- A pending event from the current workday continues to block further punches.
- An earlier workday without a checkout remains a blocker even if no review is pending.
- The queue is distinct from the geofence KPI and shows the exact blocking event, employee, work date, timestamp and location that can prevent another punch.
- A pending event must be resolved through the attendance review workflow first; the session-correction action is disabled while any event on that workday remains pending.
- Admin and Super Admin roles may append a verified historical checkout. Supervisors can view the blocker but cannot apply a correction.
- If the latest event is an open break, the administrator must provide both the verified break-end time and checkout time.
- Corrections append system-generated attendance events and an audit log. Existing source events are never edited or deleted.
- Checkout time must be in the same organization-local workday, after the last recorded event and no later than the current time. The mutation rechecks the latest event to prevent stale or concurrent corrections.
- Attendance-day summaries are recalculated using the existing shift work-bucket policy.
- The administrator must provide a reason and use a time verified with the employee or an authorized attendance record. The UI does not guess a checkout time.

## Additional QA

- A previous-day check-in with no checkout appears in the open-session panel.
- A previous-day session whose latest non-rejected event is checkout does not appear.
- A previous-day pending geofence check-in followed by a system-generated midnight checkout does not block the employee's next-day check-in; the original event remains pending for review.
- A current-day pending geofence event continues to block further punches.
- A previous-day open session remains blocked until a verified checkout is appended.
- Pending reviews are shown as blockers only when they belong to the current workday; previous-day review records remain visible but do not block after session closure.
- A supervisor can inspect open sessions but cannot submit corrections.
- An admin can correct a check-in or break-end session using a verified checkout time.
- An open break requires a verified break-end time earlier than checkout.
- Times outside the original organization-local workday, before the last event, or in the future are rejected.
- A stale event ID is rejected if another punch or correction changed the session after the panel loaded.
- Correction creates immutable system-generated event(s), recalculates the day using shift policy, and writes an audit log.
