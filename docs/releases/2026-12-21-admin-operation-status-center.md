# Release: Centralized admin operation status feedback

## Summary
- Added a shared admin status provider for operation notifications.
- Standardized success, error, warning, and informational feedback across the leave, performance, shift scheduling, team work, and overtime admin modules.
- Success notifications dismiss automatically after 3.8 seconds.
- Warning and informational notifications dismiss automatically after 6.5 seconds.
- Error notifications remain visible until manually dismissed.
- Added duplicate-message handling, a maximum of four visible notifications, accessible live-region semantics, responsive positioning, and reduced-motion support.
- Preserved contextual form validation and field-level errors where they are more useful.

## Verification
- Unit tests passed.
- Typecheck passed.
- Lint passed.
- Production build passed.

## Deployment notes
- This release commit triggers the controlled Vercel production deployment workflow.
- No Convex schema or backend changes are part of this admin notification release; no separate Convex deployment is expected.
