import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideHttpClient } from '@angular/common/http';

import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';

import {
  beforeEach,
  afterEach,
  describe,
  expect,
  it
} from 'vitest';

import { API_CONFIG } from '../../../../core/config/api.config';
import { ROLES, type AuthState } from '../../../../core/models/auth.models';
import { AuthService } from '../../../../core/services/auth.service';

import { ListingDetails } from './listing-details';

describe('Listing Details API integration', () => {

  const base = 'https://localhost:7120/api/v1';

  const listingId = '11111111-1111-4111-8111-111111111111';
  const providerId = '22222222-2222-4222-8222-222222222222';
  const categoryId = '33333333-3333-4333-8333-333333333333';
  const secondId = '44444444-4444-4444-8444-444444444444';

  const session = signal<AuthState>({
    status: 'anonymous'
  });

  const listing = {
    listingId,
    providerId,
    categoryId,
    title: 'Test heritage listing',
    listingType: 'Test experience',
    description: 'Test listing description',
    locationLabel: 'Test location',
    priceMin: 100,
    priceMax: 200,
    currencyCode: 'LKR',
    status: 'Draft',
    version: 'AAAAAAAAAAA=',
    reviewFeedback: 'Test review feedback',
    updatedAt: '2026-11-01T10:00:00Z'
  };

  const profile = {
    providerId,
    businessName: 'Test business',
    description: null,
    status: 'Approved',
    version: 'AAAAAAAAAAA=',
    allowedEditFields: [],
    reviewFeedback: null
  };

  const categories = [{
    categoryId,
    name: 'Test category',
    slug: 'test-category',
    isActive: true
  }];

  function authenticate(
    role: typeof ROLES.provider | typeof ROLES.administrator
      = ROLES.provider,
    expired = false
  ) {

    session.set({
      status: 'authenticated',
      user: {
        userId: '55555555-5555-4555-8555-555555555555',
        fullName: 'Test user',
        email: 'provider@example.invalid',
        role,
        isEmailVerified: true
      },
      accessTokenExpiresAt:
        Date.now() + (expired ? -1000 : 60000),
      refreshTokenExpiresAt: Date.now() + 120000
    });

  }

  function http() {
    return TestBed.inject(HttpTestingController);
  }

  async function open(id = listingId) {

    const harness = await RouterTestingHarness.create();

    const component = await harness.navigateByUrl(
      `/service-provider/my-listings/${id}`,
      ListingDetails
    );

    harness.detectChanges();

    return { harness, component };
  }

  function requests(id = listingId) {

    const pending = {
      listing: http().expectOne(
        `${base}/provider/listings/${id}`
      ),
      profile: http().expectOne(
        `${base}/provider/me`
      ),
      categories: http().expectOne(
        `${base}/service-categories`
      )
    };

    expect(pending.listing.request.method).toBe('GET');
    expect(pending.profile.request.method).toBe('GET');
    expect(pending.categories.request.method).toBe('GET');

    return pending;
  }

  function respond(
    id = listingId,
    data = listing,
    business = profile
  ) {

    const pending = requests(id);

    pending.listing.flush({
      success: true,
      data
    });

    pending.profile.flush({
      success: true,
      data: business
    });

    pending.categories.flush({
      success: true,
      data: categories
    });

  }

  beforeEach(() => {

    session.set({ status: 'anonymous' });

    TestBed.configureTestingModule({

      providers: [

        provideRouter([
          {
            path: 'service-provider/my-listings/:listingId',
            component: ListingDetails
          }
        ]),

        provideHttpClient(),
        provideHttpClientTesting(),

        {
          provide: API_CONFIG,
          useValue: {
            baseUrl: 'https://localhost:7120/api'
          }
        },

        {
          provide: AuthService,
          useValue: {
            state: session.asReadonly()
          }
        }

      ]

    });

  });

  afterEach(() => {
    http().verify();
  });

  it('loads owned listing information from the route ID', async () => {

    authenticate();

    const { harness, component } = await open();

    expect(component.view().kind).toBe('loading');

    respond();

    harness.detectChanges();

    const root = harness.routeNativeElement!;

    expect(component.ownedListing()?.listingId)
      .toBe(listingId);

    expect(root.textContent)
      .toContain('Test heritage listing');

    expect(root.textContent)
      .toContain('Test category');

    expect(root.textContent)
      .toContain('Test review feedback');

    expect(component.canEdit()).toBe(true);

    expect(root.querySelector('.manage-link')?.getAttribute('href'))
      .toBe(`/service-provider/my-listings/${listingId}/edit`);

    expect(root.querySelector('button[type="submit"]'))
      .toBeNull();

  });

  it('hides editing for published listings', async () => {

    authenticate();

    const { harness, component } = await open();

    respond(listingId, {
      ...listing,
      status: 'Published'
    });

    harness.detectChanges();

    expect(component.ownedListing()?.status)
      .toBe('Published');

    expect(component.canEdit()).toBe(false);

    expect(harness.routeNativeElement?.querySelector('a.manage-link'))
      .toBeNull();

  });

  it('blocks anonymous data requests', async () => {

    const { component } = await open();

    http().expectNone(() => true);
    expect(component.ownedListing()).toBeNull();

  });

  it('blocks administrator data requests', async () => {

    authenticate(ROLES.administrator);

    const { component } = await open();

    http().expectNone(() => true);
    expect(component.canEdit()).toBe(false);

  });

  it('blocks expired sessions', async () => {

    authenticate(ROLES.provider, true);

    const { component } = await open();

    http().expectNone(() => true);
    expect(component.view().kind).toBe('unavailable');

  });

  it('rejects invalid route identifiers without HTTP', async () => {

    authenticate();

    const { component } = await open('invalid-id');

    http().expectNone(() => true);

    expect(component.view().kind)
      .toBe('invalid-id');

  });

  it('rejects a foreign-owned listing', async () => {

    authenticate();

    const { harness, component } = await open();

    respond(listingId, {
      ...listing,
      providerId: secondId
    });

    harness.detectChanges();

    expect(component.view().kind).toBe('error');
    expect(component.ownedListing()).toBeNull();

    expect(harness.routeNativeElement?.textContent)
      .not.toContain(listing.description);

  });

  it('rejects a response with a different listing ID', async () => {

    authenticate();

    const { component } = await open();

    respond(listingId, {
      ...listing,
      listingId: secondId
    });

    expect(component.view().kind).toBe('error');
    expect(component.canEdit()).toBe(false);

  });

  it('rejects malformed record versions', async () => {

    authenticate();

    const { component } = await open();

    respond(listingId, {
      ...listing,
      version: 'invalid-version'
    });

    expect(component.view().kind).toBe('error');
    expect(component.ownedListing()).toBeNull();

  });

  it('handles missing listing information safely', async () => {

    authenticate();

    const { harness, component } = await open();

    const pending = requests();

    pending.listing.flush(
      { detail: 'PRIVATE TEST DETAILS' },
      { status: 404, statusText: 'Not Found' }
    );

    harness.detectChanges();

    expect(component.view().kind).toBe('not-found');

    expect(harness.routeNativeElement?.textContent)
      .not.toContain('PRIVATE TEST DETAILS');

    expect(pending.profile.cancelled).toBe(true);
    expect(pending.categories.cancelled).toBe(true);

  });

  it('cancels stale requests when the route ID changes', async () => {

    authenticate();

    const { harness } = await open();

    const previous = requests();

    const component = await harness.navigateByUrl(
      `/service-provider/my-listings/${secondId}`,
      ListingDetails
    );

    harness.detectChanges();

    expect(previous.listing.cancelled).toBe(true);
    expect(previous.profile.cancelled).toBe(true);
    expect(previous.categories.cancelled).toBe(true);

    respond(secondId, {
      ...listing,
      listingId: secondId,
      title: 'Second test listing'
    });

    harness.detectChanges();

    expect(component.ownedListing()?.listingId)
      .toBe(secondId);

    expect(harness.routeNativeElement?.textContent)
      .toContain('Second test listing');

    expect(harness.routeNativeElement?.textContent)
      .not.toContain(listing.title);

  });

  it('clears displayed listing information after logout', async () => {

    authenticate();

    const { harness, component } = await open();

    respond();
    harness.detectChanges();

    session.set({ status: 'anonymous' });
    harness.detectChanges();

    expect(component.ownedListing()).toBeNull();
    expect(component.canEdit()).toBe(false);

    expect(harness.routeNativeElement?.textContent)
      .not.toContain(listing.title);

    http().expectNone(() => true);

  });

  it('cancels pending requests after session clearance', async () => {

    authenticate();

    const { harness, component } = await open();

    const pending = requests();

    session.set({ status: 'anonymous' });
    harness.detectChanges();

    expect(pending.listing.cancelled).toBe(true);
    expect(pending.profile.cancelled).toBe(true);
    expect(pending.categories.cancelled).toBe(true);

    expect(component.view().kind).toBe('unavailable');

  });

});
