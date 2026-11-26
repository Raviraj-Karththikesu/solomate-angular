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
  ProviderProfileService
} from './provider-profile.service';

import type {
  ProviderProfile,
  CreateProviderProfileRequest,
  UpdateProviderProfileRequest
} from '../models/provider-profile.model';

describe('Provider profile mutation API', () => {

  const base = 'https://localhost:7120/api';

  const url = `${base}/v1/provider/me`;

  const expectedVersion = 'AAAAAAAAAAA=';

  const created: ProviderProfile = {

    providerId: '11111111-1111-4111-8111-111111111111',
    businessName: 'Test heritage business',
    description: 'Test description',
    status: 'Draft',
    version: expectedVersion,
    allowedEditFields: ['businessName', 'description'],
    reviewFeedback: null

  };

  const updated: ProviderProfile = {

    ...created,
    description: 'Updated description',
    version: 'AAAAAAAAAAE='

  };

  function http() {
    return TestBed.inject(HttpTestingController);
  }

  function service() {
    return TestBed.inject(ProviderProfileService);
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

  it('creates a draft using only approved POST fields', async () => {

    const input = {

      businessName: created.businessName,
      description: created.description!,
      providerId: 'untrusted-provider',
      userId: 'untrusted-user',
      status: 'Approved',
      version: 'untrusted-version',
      allowedEditFields: ['status']

    };

    const result = firstValueFrom(
      service().createOwnProfile(input)
    );

    const request = http().expectOne(url);

    expect(request.request.method).toBe('POST');

    expect(request.request.body).toEqual({

      businessName: created.businessName,
      description: created.description

    });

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

  it('omits an optional description during creation', async () => {

    const result = firstValueFrom(
      service().createOwnProfile({

        businessName: created.businessName

      })
    );

    const request = http().expectOne(url);

    expect(request.request.method).toBe('POST');

    expect(request.request.body).toEqual({

      businessName: created.businessName

    });

    request.flush({

      success: true,

      data: {
        ...created,
        description: null
      }

    }, {
      status: 201,
      statusText: 'Created'
    });

    expect((await result).description).toBeNull();

  });

  it('sends only the changed profile field and expected version', async () => {

    const input = {

      expectedVersion,
      description: 'Updated description',
      providerId: 'untrusted-provider',
      status: 'Approved',
      reviewFeedback: 'Untrusted feedback',
      version: 'untrusted-version'

    };

    const result = firstValueFrom(
      service().updateOwnProfile(input)
    );

    const request = http().expectOne(url);

    expect(request.request.method).toBe('PATCH');

    expect(request.request.body).toEqual({

      expectedVersion,
      description: 'Updated description'

    });

    expect(request.request.body.businessName)
      .toBeUndefined();

    request.flush({

      success: true,
      data: updated

    }, {
      status: 200,
      statusText: 'OK'
    });

    expect(await result).toEqual(updated);

    http().expectNone(() => true);

  });

  const invalidCreates = [

    {
      name: 'blank business name',
      body: { businessName: '   ' }
    },

    {
      name: 'oversized business name',
      body: { businessName: 'a'.repeat(151) }
    },

    {
      name: 'oversized description',
      body: {
        businessName: 'Test business',
        description: 'a'.repeat(2001)
      }
    },

    {
      name: 'explicit null description',
      body: {
        businessName: 'Test business',
        description: null
      }
    }

  ];

  it.each(invalidCreates)(
    'blocks POST with $name',
    async ({ body }) => {

      await expect(
        firstValueFrom(
          service().createOwnProfile(
            body as CreateProviderProfileRequest
          )
        )
      ).rejects.toMatchObject({
        status: null
      });

      http().expectNone(() => true);

    }
  );

  const invalidUpdates = [

    {
      name: 'malformed version',
      body: {
        expectedVersion: 'invalid',
        businessName: 'Updated business'
      }
    },

    {
      name: 'noncanonical base64 version',
      body: {
        expectedVersion: 'AAAAAAAAAAB=',
        businessName: 'Updated business'
      }
    },

    {
      name: 'no editable fields',
      body: {}
    },

    {
      name: 'null business name',
      body: { businessName: null }
    },

    {
      name: 'null description',
      body: { description: null }
    },

    {
      name: 'blank description clearing',
      body: { description: '' }
    },

    {
      name: 'blank business name',
      body: { businessName: '   ' }
    },

    {
      name: 'oversized description',
      body: { description: 'a'.repeat(2001) }
    }

  ];

  it.each(invalidUpdates)(
    'blocks PATCH with $name',
    async ({ body }) => {

      const input = {
        expectedVersion,
        ...body
      } as UpdateProviderProfileRequest;

      await expect(
        firstValueFrom(
          service().updateOwnProfile(input)
        )
      ).rejects.toMatchObject({
        status: null
      });

      http().expectNone(() => true);

    }
  );

  it.each([400, 401, 403, 404, 409, 503])(
    'normalizes POST HTTP %i without retry',
    async status => {

      const result = firstValueFrom(
        service().createOwnProfile({
          businessName: 'Test business'
        })
      );

      const caught = result.catch(error => error);

      const request = http().expectOne(url);

      expect(request.request.method).toBe('POST');

      request.flush({

        title: 'PRIVATE TEST TITLE',
        detail: 'PRIVATE TEST DETAIL'

      }, {
        status,
        statusText: 'Test error'
      });

      const error = await caught;

      expect(error.status).toBe(status);

      expect(JSON.stringify(error))
        .not.toContain('PRIVATE TEST');

      http().expectNone(() => true);

    }
  );

  it.each([400, 401, 403, 404, 409, 503])(
    'normalizes PATCH HTTP %i without retry',
    async status => {

      const result = firstValueFrom(
        service().updateOwnProfile({
          expectedVersion,
          businessName: 'Updated business'
        })
      );

      const caught = result.catch(error => error);

      const request = http().expectOne(url);

      expect(request.request.method).toBe('PATCH');

      request.flush({

        title: 'PRIVATE TEST TITLE',
        detail: 'PRIVATE TEST DETAIL'

      }, {
        status,
        statusText: 'Test error'
      });

      const error = await caught;

      expect(error.status).toBe(status);

      expect(JSON.stringify(error))
        .not.toContain('PRIVATE TEST');

      http().expectNone(() => true);

    }
  );

  it('rejects unsuccessful POST response envelopes', async () => {

    const result = firstValueFrom(
      service().createOwnProfile({
        businessName: 'Test business'
      })
    );

    http().expectOne(url).flush({

      success: false,
      data: created

    });

    await expect(result).rejects.toMatchObject({
      status: null
    });

  });

  it('rejects PATCH response envelopes without data', async () => {

    const result = firstValueFrom(
      service().updateOwnProfile({
        expectedVersion,
        businessName: 'Updated business'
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

  it('blocks POST when API configuration is unavailable', async () => {

    TestBed.overrideProvider(API_CONFIG, {
      useValue: { baseUrl: null }
    });

    await expect(
      firstValueFrom(
        service().createOwnProfile({
          businessName: 'Test business'
        })
      )
    ).rejects.toMatchObject({
      status: null
    });

    http().expectNone(() => true);

  });

  it('blocks PATCH when API configuration is unavailable', async () => {

    TestBed.overrideProvider(API_CONFIG, {
      useValue: { baseUrl: null }
    });

    await expect(
      firstValueFrom(
        service().updateOwnProfile({
          expectedVersion,
          businessName: 'Updated business'
        })
      )
    ).rejects.toMatchObject({
      status: null
    });

    http().expectNone(() => true);

  });

});
