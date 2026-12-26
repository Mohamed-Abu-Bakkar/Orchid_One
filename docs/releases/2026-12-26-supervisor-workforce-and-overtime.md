# Supervisor workforce management and overtime controls

- Grant supervisors organization-wide workforce operations permissions for teams, work assignments and shift scheduling while keeping unrelated HR administration restricted.
- Allow supervisors to adjust overtime requested minutes before submitting their recommendation, bounded by the system-detected duration and recorded in the audit log.
- Keep final overtime-minute adjustment and final approval/rejection restricted to Admin/Super Admin.
- Expose supervisor and final reviewer identities, roles and timestamps for audit visibility.
- Keep approved overtime displayed in minutes.
- Improve overtime note layout and compact system-generated attendance information into an eye-icon tooltip.

Verification: PR #37 CI run #451 passed unit tests, TypeScript typecheck, lint and production build. Production deployment authorized by the project owner.

Convex backend changes are included in this release. Vercel deployment does not deploy Convex; the Convex deployment must be completed and verified separately.