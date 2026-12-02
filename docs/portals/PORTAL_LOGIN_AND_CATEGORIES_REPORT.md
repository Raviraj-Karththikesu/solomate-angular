# Admin / service provider sign-in and Local Lens categories

## Change (this branch)
* `/login` is now a chooser. Administrators sign in at `/admin/login`, service providers at `/service-provider/login` (same `/api/auth/login`, role enforced by the portal).
* Signing in with the other portal's account is refused: the session is ended and a message points to the right page. Anonymous visits to `/admin/**` or `/service-provider/**` go to that portal's own sign-in. Sign-out returns to the portal's sign-in.
* Guards read `data.loginPath` from the route; no architecture change. `app.routes.spec.ts` updated and extended.

## Verified
| What | How | Result |
|---|---|---|
| Unit/route tests | `ng test` | 846 passed (62 files) |
| Anonymous `/admin` and `/service-provider` redirect to their own sign-in | browser | pass |
| Provider account on administrator sign-in | browser | refused with message |
| Provider account on provider sign-in | browser | provider dashboard |
| Admin account on administrator sign-in | browser | admin dashboard, Service Category Management shows the catalogue |
| Sign-out as provider | browser | provider sign-in page |
| Role enforcement on the API | script | admin to provider endpoint 403, provider to admin endpoint 403 |
| Admin creates and activates categories | admin API | Food, Local Guide, New Places, Festivals & Events, Culture & Heritage, Adventure & Outdoors |
| Provider sees active categories | API and UI (create-listing, My Listings filter) | pass |
| Provider creates drafts with a category | API and UI | "Kandy street food evening walk" (Food), "Sigiriya village guided walk" (Local Guide), rows confirmed in SQL |

## Findings that need a decision
1. **Category activation is gated by config** (`Administration:ApprovedCategorySlugs`). Only `local-demo` was approved locally, so new categories could not be activated. I approved the six slugs in the local `run-backend-local.ps1` only. Real environments need the lead to approve them.
2. **Provider profile submission always returns 409 "policy pending"** (`ProviderProfileMutationPolicy.RequireSubmissionAllowed`). A new provider therefore cannot get approved through the app, and cannot create listings. For testing I set one local test provider's profile to Approved in the local DB. The submission eligibility rules need approval before this can be completed.
3. Listing submission for review and media upload are likewise policy-gated (draft creation only).
4. Business category is per listing, not per business profile; the "Business category: Unavailable" field in business setup has no backend field.
5. The Flutter traveler app does not read provider listings (no Local Lens screen exists in `lib/`), so providers' food/guide/place/festival listings do not reach travelers yet.
6. Sessions are held in memory: a full page reload signs the user out (existing behaviour).

## Local data touched (isolated LocalDB only)
* Test account `provider.local@example.test` (same password as the local admin test account; listed in the git-ignored `.env.local-test-accounts`).
* 11 leftover "LiveCheck Category Renamed ..." categories deactivated.
* Script: `scripts/seed-local-lens-categories.mjs` (idempotent).

## Update: publishing path (backend PR #35)
Submission rules were implemented after the lead's go-ahead: profile submit (needs a description), admin approval of profiles, listing submit (needs description and location), and new admin listing review (`/api/v1/admin/listings`). `scripts/provider-publishing-flow.mjs` runs the whole flow against the local backend: 18/18, ending with the traveler seeing the listing in Local Lens. The portals now have the screens too: provider "Submit for review" on Business Profile and Listing Details, "Approve provider" on the admin provider page, and a new admin "Listing Review" page. Verified in the browser end to end (provider submits profile, admin approves, provider completes and submits a listing, admin approves and publishes; DB shows Published and an Approved decision row). Needs backend PR #35.
