# SoloMate Angular Web Application

## Run it locally (team)

Clone `solomate-backend`, `solomate-flutter` and this repo side by side (all on `develop`), then
double-click `solomate-backend\local-dev\START-SOLOMATE.cmd`. It starts the backend and this app on
http://localhost:4200. Sign in as admin `admin@solomate.test` or provider `provider@solomate.test`
(password `Demo@12345`). New providers can click **Create a service provider account**.
Details: `solomate-backend/local-dev/README.md`.

SoloMate is a travel platform with a Flutter mobile application
and an Angular web application.

The Angular application supports exactly two web roles:

- System Administrator
- Service Provider

Traveler functionality belongs to the Flutter mobile application.

## Technology

- Angular 21.2.26
- Angular CLI 21.2.31
- TypeScript strict mode
- Standalone Angular components
- SCSS
- Angular Router
- RxJS
- Vitest
- ASP.NET Core .NET 8 REST API backend
- SQL Server and EF Core backend persistence

## Architecture

Feature-Based Architecture with Component-Service Pattern.

## Getting Started

Use Node.js 22.23.2 and the project lock file.

Install dependencies:

    npm ci

Start the application:

    npx ng serve --host localhost --port 4200 --open

Application URL:

    http://localhost:4200

Production build:

    npx ng build --configuration production

Automated tests:

    npx ng test --watch=false

## Foundation Checkpoint

- Centralized design system implemented.
- Common API configuration implemented.
- Authentication state and security foundation implemented.
- Shared UI components implemented.
- Protected lazy-loaded feature routes implemented.
- Production build passed.
- 122 automated tests passed.
- Seven manual browser routing checks passed.

## Important Limitations

Live authentication is intentionally disabled pending the
approved backend HTTP authentication contract.

The current login route displays an availability notice.

The Administrator and Service Provider routes are protected
foundation entries, not completed business applications.

Do not bypass authentication guards to access protected pages.

Real-browser shared component accessibility verification and
live backend integration remain pending.

## Documentation

- docs/ARCHITECTURE.md
- docs/TEAM-DEVELOPMENT.md
- docs/BACKEND-INTEGRATION.md
- docs/TESTING.md

SoloMate project material is for authorized team use only.