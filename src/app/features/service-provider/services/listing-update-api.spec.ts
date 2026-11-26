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
  UpdateProviderListingRequest
} from '../models/provider-listing.model';

describe('Provider listing draft PATCH API', () => {

  const listingId =
    '11111111-1111-4111-8111-111111111111';

  const providerId =
    '22222222-2222-4222-8222-222222222222';

  const categoryId =
    '33333333-3333-4333-8333-333333333333';

  const expectedVersion = 'AAAAAAAAAAA=';

  const base = 'https://localhost:7120/api';

  const url =
    `${base}/v1/provider/listings/${listingId}`;

  const updated = {
    listingId,
    providerId,
    categoryId,
    title: 'Updated draft',
    listingType: 'Test experience',
    description: 'Original description',
    locationLabel: 'Original location',
    priceMin: 100,
    priceMax: 200,
    currencyCode: 'LKR',
    status: 'Draft',
    version: 'AAAAAAAAAAE=',
    reviewFeedback: null,
    updatedAt: '2026-11-01T11:00:00Z'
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

  it('sends only approved PATCH fields with the expected version', async () => {

    const input = {
      expectedVersion,
      title: 'Updated draft',
      providerId: 'untrusted-provider',
      listingId: 'untrusted-id',
      listingType: 'untrusted-type',
      status: 'Published',
      version: 'untrusted-version',
      isApproved: true
    };

    const result = firstValueFrom(
      service().updateDraft(listingId, input)
    );

    const request = http().expectOne(url);

    expect(request.request.method).toBe('PATCH');

    expect(request.request.body).toEqual({
      expectedVersion,
      title: 'Updated draft'
    });

    request.flush(
      {
        success: true,
        data: updated
      },
      {
        status: 200,
        statusText: 'OK'
      }
    );

    expect(await result).toEqual(updated);

    http().expectNone(() => true);

  });

  it('preserves zero and omits untouched optional fields', async () => {

    const input = {
      expectedVersion,
      priceMin: 0
    };

    const result = firstValueFrom(
      service().updateDraft(listingId, input)
    );

    const request = http().expectOne(url);

    expect(request.request.body).toEqual(input);

    expect(request.request.body.description)
      .toBeUndefined();

    request.flush({
      success: true,
      data: {
        ...updated,
        priceMin: 0
      }
    });

    expect((await result).priceMin).toBe(0);

  });

  const invalidCases: {
    name: string;
    id?: string;
    body: Record<string, unknown>;
  }[] = [

    {
      name: 'invalid listing identifier',
      id: '../private',
      body: { title: 'Updated draft' }
    },

    {
      name: 'zero listing identifier',
      id: '00000000-0000-0000-0000-000000000000',
      body: { title: 'Updated draft' }
    },

    {
      name: 'malformed version',
      body: {
        expectedVersion: 'invalid',
        title: 'Updated draft'
      }
    },

    {
      name: 'noncanonical base64 version',
      body: {
        expectedVersion: 'AAAAAAAAAAB=',
        title: 'Updated draft'
      }
    },

    {
      name: 'no editable fields',
      body: {}
    },

    {
      name: 'explicit null description',
      body: { description: null }
    },

    {
      name: 'explicit null location',
      body: { locationLabel: null }
    },

    {
      name: 'explicit null price',
      body: { priceMin: null }
    },

    {
      name: 'explicit null currency',
      body: { currencyCode: null }
    },

    {
      name: 'blank title',
      body: { title: '   ' }
    },

    {
      name: 'oversized title',
      body: { title: 'a'.repeat(151) }
    },

    {
      name: 'invalid category',
      body: { categoryId: 'invalid' }
    },

    {
      name: 'invalid currency',
      body: { currencyCode: 'lkr' }
    },

    {
      name: 'invalid price precision',
      body: { priceMin: 10.123 }
    },

    {
      name: 'reversed price range',
      body: { priceMin: 500, priceMax: 100 }
    }

  ];

  it.each(invalidCases)(
    'rejects $name before HTTP',
    async ({ id, body }) => {

      const request = {
        expectedVersion,
        ...body
      } as UpdateProviderListingRequest;

      await expect(
        firstValueFrom(
          service().updateDraft(
            id ?? listingId,
            request
          )
        )
      ).rejects.toMatchObject({
        status: null
      });

      http().expectNone(() => true);

    }
  );

  it.each([400, 401, 403, 404, 409, 503])(
    'normalizes HTTP %i without retry',
    async status => {

      const result = firstValueFrom(
        service().updateDraft(listingId, {
          expectedVersion,
          title: 'Updated draft'
        })
      );

      const caught = result.catch(error => error);

      const request = http().expectOne(url);

      expect(request.request.method).toBe('PATCH');

      request.flush(
        {
          title: 'PRIVATE TEST TITLE',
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

  it('rejects unsuccessful response envelopes', async () => {

    const result = firstValueFrom(
      service().updateDraft(listingId, {
        expectedVersion,
        title: 'Updated draft'
      })
    );

    http().expectOne(url).flush({
      success: false,
      data: updated
    });

    await expect(result).rejects.toMatchObject({
      status: null
    });

  });

  it('rejects response envelopes without record data', async () => {

    const result = firstValueFrom(
      service().updateDraft(listingId, {
        expectedVersion,
        title: 'Updated draft'
      })
    );

    http().expectOne(url).flush({
      success: true,
      data: null
    });

    await expect(result).rejects.toMatchObject({
      status: null
    });

  });

  it('blocks PATCH when API configuration is unavailable', async () => {

    TestBed.overrideProvider(API_CONFIG, {
      useValue: { baseUrl: null }
    });

    await expect(
      firstValueFrom(
        service().updateDraft(listingId, {
          expectedVersion,
          title: 'Updated draft'
        })
      )
    ).rejects.toMatchObject({
      status: null
    });

    http().expectNone(() => true);

  });

});
