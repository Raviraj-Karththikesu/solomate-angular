# SoloMate Angular Architecture

## Architecture Pattern

Feature-Based Architecture with Component-Service Pattern.

Components manage presentation and user interaction.
Services manage feature operations and API communication.
Models define typed data contracts.

## Directory Responsibilities

    src/app/
        core/
            config/
            guards/
            interceptors/
            models/
            services/
        shared/
            components/
            directives/
            pipes/
            utilities/
        layouts/
            auth-layout/
            admin-layout/
            provider-layout/
        features/
            auth/
            admin/
            service-provider/

    src/environments/
    src/styles/
    public/assets/

Core contains application-wide infrastructure.

Shared contains reusable UI and utilities.

Features contain independently owned business functionality.

Create missing empty directories when needed after cloning.
Git does not track empty directories.

## Design System

Reuse the existing global sm-theme class, sm-* classes,
and --sm-* CSS custom properties.

Brand palette:

- Primary Forest: #073F2C
- Dark Forest: #132D24
- Emerald: #159447
- Lime Accent: #C9EC74
- Warm Cream: #FAF8F1
- Soft Sage: #E8F3E7
- White: #FFFFFF
- Muted Text: #718078
- Border: #DFE7DF

Use accessible semantic design tokens instead of hardcoding
brand colors throughout individual feature components.

## Shared UI Inventory

- Native button directive: button[smButton]
- Status badge: sm-status-badge
- Loading indicator: sm-loading-indicator
- Empty state: sm-empty-state
- Error state: sm-error-state
- Confirmation dialog: sm-confirmation-dialog
- Pagination: sm-pagination
- Route status: sm-route-status

Inspect component source and colocated tests before use.

Shared components must not contain feature-specific
business logic or independent API calls.

## Root Routing

- / redirects to /login.
- /login displays authentication availability.
- /access-denied displays authorization feedback.
- /admin is protected and lazy-loaded.
- /service-provider is protected and lazy-loaded.
- Unknown routes display not-found feedback.

Canonical web roles:

- SYSTEM_ADMINISTRATOR
- SERVICE_PROVIDER

TRAVELER is not permitted in the Angular application.

Never remove authentication or role protection.

Server-side authorization remains authoritative.