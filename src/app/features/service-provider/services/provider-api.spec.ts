import { TestBed } from '@angular/core/testing';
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

import { firstValueFrom } from 'rxjs';

import {
  API_CONFIG
} from '../../../core/config/api.config';

import {
  ProviderAccountService
} from './provider-account.service';

import {
  ProviderProfileService
} from './provider-profile.service';

import {
  ProviderDashboardService
} from './provider-dashboard.service';

import {
  ProviderListingService
} from './provider-listing.service';

import {
  ProviderCategoryService
} from './provider-category.service';

describe('Provider read API contracts', () => {

  const base = 'https://localhost:7120/api';

  const listingId =
    '11111111-1111-4111-8111-111111111111';

  const providerId =
    '22222222-2222-4222-8222-222222222222';

  const categoryId =
    '33333333-3333-4333-8333-333333333333';

  const account = {
    userId: '44444444-4444-4444-8444-444444444444',
    fullName: 'Test provider',
    email: 'provider@example.com',
    phoneNumber: null,
    isEmailVerified: true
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

  const listing = {
    listingId,
    providerId,
    categoryId,
    listingType: 'Test type',
    title: 'Test listing',
    description: null,
    locationLabel: null,
    priceMin: null,
    priceMax: null,
    currencyCode: null,
    status: 'Draft',
    version: 'AAAAAAAAAAA=',
    reviewFeedback: null,
    updatedAt: '2026-11-01T10:00:00Z'
  };

  function http(): HttpTestingController {
    return TestBed.inject(HttpTestingController);
  }

  beforeEach(() => {

    TestBed.configureTestingModule({

      providers: [

        provideHttpClient(),
        provideHttpClientTesting(),

        {
          provide: API_CONFIG,
          useValue: { baseUrl: base }
        }

      ]

    });
  });

  afterEach(() => {
    http().verify();
  });

  it('loads only the current provider account', async () => {

    const service =
      TestBed.inject(ProviderAccountService);

    const result = firstValueFrom(
      service.getOwnAccount()
    );

    const request = http().expectOne(
      `${base}/v1/provider/account`
    );

    expect(request.request.method).toBe('GET');

    request.flush({
      success: true,
      data: account
    });

    expect(await result).toEqual(account);

  });

  it('loads the current business profile', async () => {

    const service =
      TestBed.inject(ProviderProfileService);

    const result = firstValueFrom(
      service.getOwnProfile()
    );

    const request = http().expectOne(
      `${base}/v1/provider/me`
    );

    expect(request.request.method).toBe('GET');

    request.flush({
      success: true,
      data: profile
    });

    expect(await result).toEqual(profile);

  });

  it('loads the provider dashboard summary', async () => {

    const service =
      TestBed.inject(ProviderDashboardService);

    const summary = {
      providerId,
      businessName: 'Test business',
      profileStatus: 'Approved',
      totalListings: 0,
      draftListings: 0,
      pendingReviewListings: 0,
      publishedListings: 0,
      changesRequestedListings: 0,
      rejectedListings: 0,
      archivedListings: 0,
      unpublishedListings: 0
    };

    const result = firstValueFrom(
      service.getOwnSummary()
    );

    const request = http().expectOne(
      `${base}/v1/provider/dashboard/summary`
    );

    expect(request.request.method).toBe('GET');

    request.flush({
      success: true,
      data: summary
    });

    expect(await result).toEqual(summary);

  });

  it('loads listings with server pagination', async () => {

    const service =
      TestBed.inject(ProviderListingService);

    const result = firstValueFrom(
      service.getOwnListings(2, 10)
    );

    const request = http().expectOne(
      item => item.url === `${base}/v1/provider/listings`
    );

    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('pageSize')).toBe('10');

    const data = {
      items: [listing],
      page: 2,
      pageSize: 10,
      totalCount: 11
    };

    request.flush({
      success: true,
      data
    });

    expect(await result).toEqual(data);

  });

  it('loads a specific listing by GUID', async () => {

    const service =
      TestBed.inject(ProviderListingService);

    const result = firstValueFrom(
      service.getOwnListing(listingId)
    );

    const request = http().expectOne(
      `${base}/v1/provider/listings/${listingId}`
    );

    expect(request.request.method).toBe('GET');

    request.flush({
      success: true,
      data: listing
    });

    expect(await result).toEqual(listing);

  });

  it('loads the approved category catalogue', async () => {

    const service =
      TestBed.inject(ProviderCategoryService);

    const categories = [{
      categoryId,
      name: 'Test category',
      slug: 'test-category',
      isActive: true
    }];

    const result = firstValueFrom(
      service.getActiveCategories()
    );

    const request = http().expectOne(
      `${base}/v1/service-categories`
    );

    expect(request.request.method).toBe('GET');

    request.flush({
      success: true,
      data: categories
    });

    expect(await result).toEqual(categories);

  });

  it.each([400, 401, 403, 404, 409, 503])(
    'normalizes HTTP %i without exposing private text',
    async status => {

      const service =
        TestBed.inject(ProviderProfileService);

      const result = firstValueFrom(
        service.getOwnProfile()
      );

      http().expectOne(
        `${base}/v1/provider/me`
      ).flush(
        {
          title: 'PRIVATE TEST EXCEPTION',
          detail: 'PRIVATE TEST DETAIL'
        },
        {
          status,
          statusText: 'Test error'
        }
      );

      const error = await result.catch(value => value);

      expect(error.status).toBe(status);

      expect(JSON.stringify(error))
        .not.toContain('PRIVATE TEST');

    }
  );

  it('rejects invalid listing identifiers without HTTP', async () => {

    const service =
      TestBed.inject(ProviderListingService);

    await expect(firstValueFrom(
      service.getOwnListing('../private')
    )).rejects.toMatchObject({
      status: null
    });

    http().expectNone(() => true);

  });

  it('rejects unsupported pagination without HTTP', async () => {

    const service =
      TestBed.inject(ProviderListingService);

    await expect(firstValueFrom(
      service.getOwnListings(1, 101)
    )).rejects.toMatchObject({
      status: null
    });

    http().expectNone(() => true);

  });

  it('fails closed when API configuration is unavailable', async () => {

    TestBed.overrideProvider(API_CONFIG, {
      useValue: { baseUrl: null }
    });

    const service =
      TestBed.inject(ProviderAccountService);

    await expect(firstValueFrom(
      service.getOwnAccount()
    )).rejects.toMatchObject({
      status: null
    });

    http().expectNone(() => true);

  });

  it('rejects an unsuccessful response envelope', async () => {

    const service =
      TestBed.inject(ProviderAccountService);

    const result = firstValueFrom(
      service.getOwnAccount()
    );

    http().expectOne(
      `${base}/v1/provider/account`
    ).flush({
      success: false,
      data: account
    });

    await expect(result).rejects.toMatchObject({
      status: null
    });

  });

  it('rejects a success envelope with missing data', async () => {

    const service =
      TestBed.inject(ProviderProfileService);

    const result = firstValueFrom(
      service.getOwnProfile()
    );

    http().expectOne(
      `${base}/v1/provider/me`
    ).flush({
      success: true,
      data: null
    });

    await expect(result).rejects.toMatchObject({
      status: null
    });

  });

});
