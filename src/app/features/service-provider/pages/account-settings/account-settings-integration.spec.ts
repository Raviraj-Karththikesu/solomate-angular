import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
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
import { AuthService } from '../../../../core/services/auth.service';

import {
  ROLES,
  type AuthState
} from '../../../../core/models/auth.models';

import type {
  ProviderProfile
} from '../../models/provider-profile.model';

import { AccountSettings } from './account-settings';

describe('Account settings authenticated reads', () => {

  const base = 'https://localhost:7120/api';

  const accountUrl = `${base}/v1/provider/account`;

  const profileUrl = `${base}/v1/provider/me`;

  const userId =
    '11111111-1111-4111-8111-111111111111';

  const providerId =
    '22222222-2222-4222-8222-222222222222';

  const session = signal<AuthState>({
    status: 'anonymous'
  });

  const account = {

    userId,
    fullName: 'Test provider',
    email: 'provider@example.invalid',
    phoneNumber: null,
    isEmailVerified: true

  };

  const profile: ProviderProfile = {

    providerId,
    businessName: 'Test business',
    description: null,
    status: 'Approved',
    version: 'AAAAAAAAAAA=',
    allowedEditFields: [],
    reviewFeedback: null

  };

  function authenticate(
    role: typeof ROLES.provider |
      typeof ROLES.administrator = ROLES.provider,
    expired = false
  ) {

    session.set({

      status: 'authenticated',

      user: {
        userId,
        fullName: account.fullName,
        email: account.email,
        role,
        isEmailVerified: true
      },

      accessTokenExpiresAt:
        Date.now() + (expired ? -1000 : 60000),

      refreshTokenExpiresAt:
        Date.now() + 120000

    });

  }

  function http() {
    return TestBed.inject(HttpTestingController);
  }

  function open() {

    const fixture =
      TestBed.createComponent(AccountSettings);

    fixture.detectChanges();

    return fixture;

  }

  function accountRequest() {

    return http().expectOne({
      url: accountUrl,
      method: 'GET'
    });

  }

  function profileRequest() {

    return http().expectOne({
      url: profileUrl,
      method: 'GET'
    });

  }

  function loadAccount() {

    accountRequest().flush({
      success: true,
      data: account
    });

  }

  function loadProfile() {

    profileRequest().flush({
      success: true,
      data: profile
    });

  }

  beforeEach(() => {

    session.set({ status: 'anonymous' });

    TestBed.configureTestingModule({

      imports: [AccountSettings],

      providers: [

        provideRouter([]),

        provideHttpClient(),
        provideHttpClientTesting(),

        {
          provide: API_CONFIG,
          useValue: { baseUrl: base }
        },

        {
          provide: AuthService,
          useValue: {
            state: session.asReadonly(),
            currentState: () => session()
          }
        }

      ]

    });

  });

  afterEach(() => {
    http().verify();
  });

  it('loads verified account identity and owned profile as read-only fields', () => {

    authenticate();

    const fixture = open();

    expect(fixture.componentInstance.view().kind)
      .toBe('loading');

    http().expectNone(profileUrl);

    loadAccount();
    loadProfile();

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.displayAccount())
      .toEqual(account);

    expect(fixture.componentInstance.displayProfile())
      .toEqual(profile);

    expect(
      (root.querySelector('#account-email') as HTMLInputElement).value
    ).toBe(account.email);

    expect(
      (root.querySelector('#business-profile-status') as HTMLInputElement).value
    ).toBe('Approved');

    expect(
      Array.from(root.querySelectorAll('input'))
        .every(field => field.readOnly)
    ).toBe(true);

    expect(fixture.componentInstance.emailVerificationLabel)
      .toBe('Verified');

    // The only button is Sign out.
    expect([...root.querySelectorAll('button')].map(b => b.textContent?.trim()))
      .toEqual(['Sign out']);

    http().expectNone(() => true);

  });

  it('preserves valid account information when the profile returns 404', () => {

    authenticate();

    const fixture = open();

    loadAccount();

    profileRequest().flush({}, {
      status: 404,
      statusText: 'Not Found'
    });

    fixture.detectChanges();

    expect(fixture.componentInstance.displayAccount())
      .toEqual(account);

    expect(fixture.componentInstance.displayProfile())
      .toBeNull();

    expect(fixture.componentInstance.notice())
      .toContain('No business profile was returned');

    http().expectNone(() => true);

  });

  it.each([403, 404])(
    'blocks private data and further reads on account HTTP %i',
    status => {

      authenticate();

      const fixture = open();

      accountRequest().flush({
        detail: 'PRIVATE INTERNAL DETAIL'
      }, {
        status,
        statusText: 'Test error'
      });

      fixture.detectChanges();

      expect(fixture.componentInstance.view().kind)
        .toBe('error');

      expect(fixture.componentInstance.displayAccount())
        .toBeNull();

      expect(fixture.componentInstance.notice())
        .not.toContain('PRIVATE INTERNAL DETAIL');

      http().expectNone(() => true);

    }
  );

  it('rejects a response belonging to another account', () => {

    authenticate();

    const fixture = open();

    accountRequest().flush({

      success: true,

      data: {
        ...account,
        userId: providerId
      }

    });

    expect(fixture.componentInstance.view().kind)
      .toBe('error');

    expect(fixture.componentInstance.displayAccount())
      .toBeNull();

    http().expectNone(() => true);

  });

  it('rejects malformed account responses', () => {

    authenticate();

    const fixture = open();

    accountRequest().flush({

      success: true,

      data: {
        ...account,
        isEmailVerified: 'true'
      }

    });

    expect(fixture.componentInstance.view().kind)
      .toBe('error');

    http().expectNone(() => true);

  });

  it('rejects malformed profile responses', () => {

    authenticate();

    const fixture = open();

    loadAccount();

    profileRequest().flush({

      success: true,

      data: {
        ...profile,
        version: 'invalid'
      }

    });

    expect(fixture.componentInstance.view().kind)
      .toBe('error');

    expect(fixture.componentInstance.displayProfile())
      .toBeNull();

    expect(fixture.componentInstance.displayAccount())
      .toBeNull();

  });

  it.each([403, 503])(
    'fails closed when profile service returns HTTP %i',
    status => {

      authenticate();

      const fixture = open();

      loadAccount();

      profileRequest().flush({}, {
        status,
        statusText: 'Test error'
      });

      expect(fixture.componentInstance.view().kind)
        .toBe('error');

      expect(fixture.componentInstance.displayAccount())
        .toBeNull();

      expect(fixture.componentInstance.displayProfile())
        .toBeNull();

      http().expectNone(() => true);

    }
  );

  it.each([
    'anonymous',
    'administrator',
    'expired'
  ] as const)(
    'does not load private data for %s sessions',
    kind => {

      if (kind === 'administrator') {
        authenticate(ROLES.administrator);
      }

      if (kind === 'expired') {
        authenticate(ROLES.provider, true);
      }

      const fixture = open();

      expect(fixture.componentInstance.displayAccount())
        .toBeNull();

      http().expectNone(() => true);

    }
  );

  it('cancels pending account requests on logout', () => {

    authenticate();

    const fixture = open();

    const request = accountRequest();

    session.set({ status: 'anonymous' });

    fixture.detectChanges();

    expect(request.cancelled).toBe(true);

    expect(fixture.componentInstance.displayAccount())
      .toBeNull();

    http().expectNone(profileUrl);

  });

  it('cancels pending profile reads on logout', () => {

    authenticate();

    const fixture = open();

    loadAccount();

    const request = profileRequest();

    session.set({ status: 'anonymous' });

    fixture.detectChanges();

    expect(request.cancelled).toBe(true);

    expect(fixture.componentInstance.displayAccount())
      .toBeNull();

    expect(fixture.componentInstance.displayProfile())
      .toBeNull();

  });

  it('clears previously loaded account and profile on logout', () => {

    authenticate();

    const fixture = open();

    loadAccount();
    loadProfile();

    session.set({ status: 'anonymous' });

    fixture.detectChanges();

    expect(fixture.componentInstance.displayAccount())
      .toBeNull();

    expect(fixture.componentInstance.displayProfile())
      .toBeNull();

    expect(
      fixture.nativeElement.querySelector('#account-email').value
    ).toBe('Unavailable');

  });

  it('keeps isolated preview free of API calls when configuration is null', () => {

    TestBed.overrideProvider(API_CONFIG, {
      useValue: { baseUrl: null }
    });

    const fixture = open();

    expect(fixture.componentInstance.displayAccount())
      .toBeNull();

    expect(fixture.componentInstance.displayProfile())
      .toBeNull();

    http().expectNone(() => true);

  });

});