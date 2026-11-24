# Team Development Guidelines

## Project Lead

Owns:

- Common Angular architecture.
- Global design system.
- Shared components.
- Common API and authentication infrastructure.
- Root application routing.
- Cross-module integration.
- Final Pull Request review and merge.

## Jeni - System Administration

Assigned feature directory:

    src/app/features/admin/

Assigned layout directory:

    src/app/layouts/admin-layout/

Feature routing file:

    src/app/features/admin/admin.routes.ts

Development responsibilities:

- Administration layout and navigation.
- Dashboard.
- User Management.
- Provider Management.
- Report Management.
- Service Category Management.
- Audit Logs.
- Approved backend API integration.
- Module-specific testing and bug fixing.

Proposed feature branch:

    feat/jeni-admin-frontend

## Vimaltan - Service Provider

Assigned feature directory:

    src/app/features/service-provider/

Assigned layout directory:

    src/app/layouts/provider-layout/

Feature routing file:

    src/app/features/service-provider/provider.routes.ts

Development responsibilities:

- Service Provider layout and navigation.
- Provider Dashboard.
- Provider profile management.
- Approved document management functionality.
- Approved listing management functionality.
- Approved backend API integration.
- Module-specific testing and bug fixing.

Proposed feature branch:

    feat/vimaltan-provider-frontend

## Mandatory Development Rules

1. Work within assigned feature and layout directories.
2. Reuse the centralized design system.
3. Keep business logic outside presentation components.
4. Use typed request and response models.
5. Verify actual backend contracts before API integration.
6. Do not fabricate API responses or production statistics.
7. Do not introduce fake authentication.
8. Do not remove or bypass route guards.
9. Do not modify shared infrastructure without approval.
10. Do not add dependencies without approval.
11. Keep secrets and credentials out of source control.
12. Complete independent development and testing.
13. Report genuine blockers to the project lead.
14. Preserve detailed development evidence locally.

## Git Workflow

The approved repository and foundation commit will be
communicated by the project lead during handover.

After handover, create an individual feature branch
from the approved develop baseline.

Submit a Pull Request targeting develop.

Do not push directly to main or develop.

Do not merge your own Pull Request.

Do not use force push.

## Completion Requirements

Each developer must provide:

- Implemented feature inventory.
- Verified API inventory.
- Production build result.
- Unit and integration test results.
- Responsive and accessibility verification.
- Relevant screenshots.
- Remaining dependencies and exclusions.
- Final commit SHA and Pull Request link.

Routine intermediate development does not require separate
project-lead approval within the authorized scope.