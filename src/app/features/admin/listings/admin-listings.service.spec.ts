import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { API_CONFIG } from '../../../core/config/api.config';
import { AuthService } from '../../../core/services/auth.service';
import { ROLES, type AuthState } from '../../../core/models/auth.models';
import { AdminListingsService } from './admin-listings.service';
import {
  DEFAULT_LISTING_QUERY, canReviewListing, createListingReview, parseListing, parseListingPage,
  statusAfter, validateListingQuery, validListingVersion, type AdminListing, type ListingDecision,
} from './admin-listings.models';

const listing: AdminListing = {
  listingId: '00000000-0000-4000-8000-0000000000a1', title: 'Kandy street food evening walk',
  businessName: 'Ceylon Kitchen Trails', categoryName: 'Food', status: 'PendingReview',
  updatedAt: '2026-12-02T01:00:00Z', version: 'AAAAAAAAAAE=',
};
const page = { items: [listing], totalCount: 1, page: 1, pageSize: 20 };

describe('Listing review contracts', () => {
  it('parses a direct listing and page', () => {
    expect(parseListing(listing)).toEqual(listing);
    expect(parseListingPage(page)).toEqual(page);
  });
  it('rejects envelopes, bad ids, bad dates and duplicates', () => {
    expect(() => parseListingPage({ success: true, data: page })).toThrow();
    expect(() => parseListing({ ...listing, listingId: 'bad' })).toThrow();
    expect(() => parseListing({ ...listing, updatedAt: 'bad' })).toThrow();
    expect(() => parseListingPage({ ...page, items: [listing, listing], totalCount: 2 })).toThrow();
  });
  it('discards private extra fields', () => {
    expect(parseListing({ ...listing, internalNotes: 'x' })).toEqual(listing);
  });
  it.each(['AQ==', '', null])('rejects bad version %s', v => expect(validListingVersion(v)).toBe(false));
  it('only pending listings are reviewable', () => {
    expect(canReviewListing(listing)).toBe(true);
    expect(canReviewListing({ ...listing, status: 'Published' })).toBe(false);
  });
  it('builds exact requests and requires a reason', () => {
    expect(createListingReview(listing, 'Approved', ' Ok ')).toEqual({ decision: 'Approved', reason: 'Ok', expectedVersion: listing.version });
    expect(() => createListingReview(listing, 'Rejected', '   ')).toThrow();
    expect(() => createListingReview(listing, 'Published' as ListingDecision, 'x')).toThrow();
  });
  it('approval publishes', () => {
    expect(statusAfter('Approved')).toBe('Published');
    expect(statusAfter('Rejected')).toBe('Rejected');
  });
  it('rejects an invalid query', () => {
    expect(() => validateListingQuery({ page: 0, pageSize: 20 })).toThrow();
    expect(() => validateListingQuery({ page: 1, pageSize: 101 })).toThrow();
  });
});

describe('Listing review HTTP', () => {
  const url = 'https://localhost:7120/api/v1/admin/listings';
  let session: AuthState;
  let service: AdminListingsService;
  let http: HttpTestingController;

  beforeEach(() => {
    session = {
      status: 'authenticated',
      user: { userId: '00000000-0000-4000-8000-000000000002', fullName: 'Test Admin', email: 'admin@example.invalid', role: ROLES.administrator, isEmailVerified: true },
      accessTokenExpiresAt: Date.now() + 60000,
    } as AuthState;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: API_CONFIG, useValue: { baseUrl: 'https://localhost:7120/api' } },
        { provide: AuthService, useValue: { currentState: () => session } },
      ],
    });
    service = TestBed.inject(AdminListingsService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('GETs the pending queue with exact params', () => {
    const next = vi.fn();
    service.getListings(DEFAULT_LISTING_QUERY).subscribe(next);
    const req = http.expectOne(r => r.url === url);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('status')).toBe('PendingReview');
    expect(req.request.params.get('page')).toBe('1');
    req.flush(page);
    expect(next).toHaveBeenCalledWith(page);
  });

  it.each(['Approved', 'ChangesRequested', 'Rejected'] as const)('POSTs the exact %s contract', decision => {
    const next = vi.fn();
    service.reviewListing(listing, decision, 'Reviewed').subscribe(next);
    const req = http.expectOne(`${url}/${listing.listingId}/review`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ decision, reason: 'Reviewed', expectedVersion: listing.version });
    const updated = { ...listing, status: statusAfter(decision), version: 'AAAAAAAAAAI=' };
    req.flush(updated);
    expect(next).toHaveBeenCalledWith(updated);
  });

  it('rejects a response that does not show the decision', () => {
    const error = vi.fn();
    service.reviewListing(listing, 'Approved', 'Reviewed').subscribe({ error });
    http.expectOne(`${url}/${listing.listingId}/review`).flush({ ...listing, status: 'Rejected', version: 'AAAAAAAAAAI=' });
    expect(error).toHaveBeenCalledOnce();
  });

  it('blocks anonymous and provider sessions before any HTTP', () => {
    const error = vi.fn();
    session = { status: 'anonymous' } as AuthState;
    service.getListings(DEFAULT_LISTING_QUERY).subscribe({ error });
    service.reviewListing(listing, 'Approved', 'Reviewed').subscribe({ error });
    http.expectNone(() => true);
    expect(error).toHaveBeenCalledTimes(2);
  });
});
