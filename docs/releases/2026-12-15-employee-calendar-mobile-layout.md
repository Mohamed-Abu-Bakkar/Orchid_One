# Employee Calendar Mobile Layout Fix — 2026-12-15

## Summary
The employee calendar now uses scoped Orchid-native CSS instead of Tailwind utility classes, matching the application's actual styling pipeline.

## Changes
- Enforced a seven-column grid for weekdays and dates.
- Added responsive date-cell sizing and touch targets for small screens.
- Improved event marker and legend spacing.
- Styled the selected-date panel and event cards using Orchid design tokens.
- Kept calendar data and Convex query behavior unchanged.

## Validation
GitHub Actions CI run 49464337781 passed:
- Unit tests
- TypeScript typecheck
- ESLint
- Next.js production build

## Release
Production release triggered after CI passed.
