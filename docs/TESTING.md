# Frontend Testing Requirements

## Baseline

Foundation checkpoint dated 24 November 2026.

- Automated tests: 122 passed.
- Test files: 12 passed.
- Browser routing checks: 7 passed.
- Production build: passed.

## Mandatory Commands

    npx tsc -p tsconfig.app.json --noEmit

    npx tsc -p tsconfig.spec.json --noEmit

    npx ng build --configuration production

    npx ng test --watch=false

## Existing Test Coverage

- Root application.
- Root routing and role separation.
- API URL configuration and trust boundaries.
- Authentication and session security.
- HTTP error normalization.
- Shared button directive.
- Status badge.
- Loading indicator.
- Empty state.
- Error state.
- Confirmation dialog.
- Pagination.

## Browser Routing Checks

- Root URL redirects to login.
- Login availability notice renders.
- Anonymous Admin access redirects to login.
- Anonymous Provider access redirects to login.
- Access-denied page renders.
- Unknown route displays not-found feedback.
- Anonymous nested Admin access redirects to login.

## Remaining Verification

Automated dialog tests do not establish complete native
browser accessibility.

Real-browser focus containment, focus restoration,
keyboard interaction, background inertness, responsive
layouts and reduced-motion behavior must be verified.

Live authentication and actual backend integration
remain separate acceptance requirements.

Synthetic test fixtures are permitted in test files only.

Do not weaken existing regression tests.

Never report unexecuted tests as passed.