# Compact overtime details and responsive approval panel

- Replace the permanently visible overtime detection explanation with an eye icon and hover/focus tooltip beside the requested minutes.
- Keep requested minutes visible while revealing the system-generated reason only on demand.
- Redesign the overtime request panel width, spacing, labels, text wrapping, inputs and action buttons to prevent sideways overflow in the Hourly Workforce table.
- Preserve supervisor recommendation and administrator final approval workflows.

Verification: CI run #463 passed unit tests, TypeScript typecheck, lint and production build. Production deployment authorized by the project owner.

Frontend-only change; no Convex deployment is required.