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
  ProviderListingService
} from './provider-listing.service';

import type {
  CreateProviderListingRequest
} from '../models/provider-listing.model';

describe('Provider listing draft creation API', () => {

  const base = 'https://localhost:7120/api';

  const url = `${base}/v1/provider/listings`;

  const categoryId =
    '33333333-3333-4333-8333-333333333333';

  const providerId =
    '22222222-2222-4222-8222-222222222222';

  const listingId =
    '11111111-1111-4111-8111-111111111111';

  const input: CreateProviderListingRequest = {
    categoryId,
    listingType: 'Test experience',
    title: 'Test listing',
    description: 'Test description',
    locationLabel: 'Test location',
    priceMin: 100.25,
    priceMax: 200.50,
    currencyCode: 'LKR'
  };

  const created = {
    ...input,
    listingId,
    providerId,
    status: 'Draft',
    version: 'AAAAAAAAAAA=',
    reviewFeedback: null,
    updatedAt: '2026-11-01T10:00:00Z'
  };

  function http() {
    return TestBed.inject(HttpTestingController);
  }

  function service() {
    return TestBed.inject(ProviderListingService);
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

  it('creates an authorized request body and handles HTTP 201', async () => {

    const supplied = {

      ...input,

      providerId: 'untrusted-provider',
      userId: 'untrusted-user',
      listingId: 'untrusted-listing',
      status: 'Published',
      version: 'untrusted-version',
      isApproved: true

    };

    const result = firstValueFrom(
      service().createDraft(supplied)
    );

    const request = http().expectOne(url);

    expect(request.request.method).toBe('POST');

    // Protected extra fields must not be transmitted.
    expect(request.request.body).toEqual(input);

    request.flush(
      {
        success: true,
        data: created
      },
      {
        status: 201,
        statusText: 'Created'
      }
    );

    expect(await result).toEqual(created);

    http().expectNone(() => true);

  });

  it('supports optional fields and preserves zero prices', async () => {

    const minimum: CreateProviderListingRequest = {

      categoryId,
      listingType: 'Test experience',
      title: 'Test listing',
      priceMin: 0

    };

    const body = {

      ...minimum,

      description: null,
      locationLabel: null,
      priceMax: null,
      currencyCode: null

    };

    const result = firstValueFrom(
      service().createDraft(minimum)
    );

    const request = http().expectOne(url);

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(body);

    request.flush(
      {
        success: true,
        data: {
          ...created,
          ...body
        }
      },
      {
        status: 201,
        statusText: 'Created'
      }
    );

    expect((await result).priceMin).toBe(0);

  });

  const invalidCases: {
    name: string;
    patch: Partial<CreateProviderListingRequest>;
  }[] = [

    {
      name: 'invalid category identifier',
      patch: { categoryId: '../private' }
    },

    {
      name: 'empty category GUID',
      patch: {
        categoryId:
          '00000000-0000-0000-0000-000000000000'
      }
    },

    {
      name: 'blank title',
      patch: { title: '   ' }
    },

    {
      name: 'oversized title',
      patch: { title: 'a'.repeat(151) }
    },

    {
      name: 'blank listing type',
      patch: { listingType: '   ' }
    },

    {
      name: 'oversized listing type',
      patch: { listingType: 'a'.repeat(51) }
    },

    {
      name: 'oversized description',
      patch: { description: 'a'.repeat(2001) }
    },

    {
      name: 'oversized location',
      patch: { locationLabel: 'a'.repeat(201) }
    },

    {
      name: 'invalid currency',
      patch: { currencyCode: 'lkr' }
    },

    {
      name: 'negative price',
      patch: { priceMin: -1 }
    },

    {
      name: 'excessive decimal precision',
      patch: { priceMin: 10.123 }
    },

    {
      name: 'unsafe JavaScript price',
      patch: { priceMin: 2 ** 46 }
    },

    {
      name: 'reversed price range',
      patch: { priceMin: 500, priceMax: 100 }
    },

    {
      name: 'non-finite price',
      patch: { priceMax: Number.POSITIVE_INFINITY }
    }

  ];

  it.each(invalidCases)(
    'rejects $name without sending HTTP',
    async ({ patch }) => {

      await expect(
        firstValueFrom(
          service().createDraft({
            ...input,
            ...patch
          })
        )
      ).rejects.toMatchObject({
        status: null
      });

      http().expectNone(() => true);

    }
  );

  it.each([400, 401, 403, 409, 503])(
    'normalizes HTTP %i without retry or private details',
    async status => {

      const result = firstValueFrom(
        service().createDraft(input)
      );

      const caught = result.catch(error => error);

      const request = http().expectOne(url);

      expect(request.request.method).toBe('POST');

      request.flush(
        {
          title: 'PRIVATE TEST ERROR',
          detail: 'PRIVATE TEST DETAIL'
        },
        {
          status,
          statusText: 'Test error'
        }
      );

      const error = await caught;

      expect(error.status).toBe(status);

      expect(JSON.stringify(error))
        .not.toContain('PRIVATE TEST');

      http().expectNone(() => true);

    }
  );

  it('rejects an unsuccessful creation envelope', async () => {

    const result = firstValueFrom(
      service().createDraft(input)
    );

    http().expectOne(url).flush({
      success: false,
      data: created
    });

    await expect(result).rejects.toMatchObject({
      status: null
    });

  });

  it('rejects a creation envelope without record data', async () => {

    const result = firstValueFrom(
      service().createDraft(input)
    );

    http().expectOne(url).flush({
      success: true,
      data: null
    });

    await expect(result).rejects.toMatchObject({
      status: null
    });

  });

  it('rejects creation when API configuration is unavailable', async () => {

    TestBed.overrideProvider(API_CONFIG, {
      useValue: { baseUrl: null }
    });

    await expect(
      firstValueFrom(
        service().createDraft(input)
      )
    ).rejects.toMatchObject({
      status: null
    });

    http().expectNone(() => true);

  });

});
