# Backend Integration

## Backend Technology

- ASP.NET Core .NET 8
- REST APIs
- Centralized JWT authentication
- EF Core
- SQL Server

## Audited Backend Reference

    b62e45be64cc7109ff395be1f70ff8fb148bc687

This is the previously audited source reference,
not a guarantee of the latest remote revision.

## Development Configuration

Angular origin:

    http://localhost:4200

Development HTTPS API base:

    https://localhost:7120/api

The API origin, running host, development certificate
and current CORS policy must be verified before integration.

Do not disable browser or server security.

## Common Infrastructure

Use the centralized API configuration, AuthService,
JWT interceptor, authentication guards and HTTP error handling.

Do not create duplicate authentication services.

## Authentication Status

The audited backend declares:

    POST /api/auth/login
    POST /api/auth/refresh
    POST /api/auth/logout

These routes were not active in the audited API host.

Live frontend authentication remains disabled until
the project lead verifies the published HTTP contracts.

Tokens are currently designed for private in-memory storage.

Do not store tokens in localStorage, sessionStorage,
IndexedDB or browser cookies without separate approval.

Do not attach tokens to untrusted destinations.

Do not treat decoded JWT claims as server authorization.

## Feature Integration Rules

- Inspect actual controller routes and DTO contracts.
- Use the centralized trusted API base configuration.
- Preserve backend authorization requirements.
- Preserve RowVersion and concurrency requirements.
- Do not invent unsupported actions or status transitions.
- Handle validation, forbidden, missing, conflict,
  rate-limit and dependency-unavailable responses.
- Do not automatically retry mutation requests.
- Do not display sensitive internal exception details.

## Pending Cross-Module Dependencies

- Published authentication endpoints and HTTP contracts.
- Actual Administrator and Service Provider login testing.
- Session expiry and logout navigation for active pages.
- Provider submission and mandatory document rules.
- Provider approval and publication policy completion.
- Protected document storage.
- Centralized notification integration.
- Final combined frontend and backend verification.

Unapproved or unavailable functionality must remain
disabled and must not be reported as completed.