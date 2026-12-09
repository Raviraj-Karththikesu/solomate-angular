import { of } from 'rxjs';
import { ProviderCategoryService } from '../../services/provider-category.service';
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

import {
  API_CONFIG
} from '../../../../core/config/api.config';

import {
  ROLES,
  type AuthState
} from '../../../../core/models/auth.models';

import {
  AuthService
} from '../../../../core/services/auth.service';

import type {
  ProviderProfile
} from '../../models/provider-profile.model';

import { BusinessProfile } from './business-profile';

describe('Business profile API integration', () => {

  const base = 'https://localhost:7120/api';
  const url = `${base}/v1/provider/me`;

  const session = signal<AuthState>({
    status: 'anonymous'
  });

  const profile: ProviderProfile = {
    providerId: '22222222-2222-4222-8222-222222222222',
    businessName: 'Test heritage business',
    description: 'Test business description',
    status: 'ChangesRequested',
    version: 'AAAAAAAAAAA=',
    allowedEditFields: ['businessName', 'description'],
    reviewFeedback: 'Test review feedback'
  };

  function authenticate(
    role: typeof ROLES.provider | typeof ROLES.administrator
      = ROLES.provider,
    expired = false
  ) {

    session.set({
      status: 'authenticated',
      user: {
        userId: '11111111-1111-4111-8111-111111111111',
        fullName: 'Test user',
        email: 'provider@example.invalid',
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

  function createProfile(setupMode = false) {

    const fixture =
      TestBed.createComponent(BusinessProfile);

    fixture.componentRef.setInput(
      'setupMode',
      setupMode
    );

    fixture.detectChanges();

    return fixture;

  }

  function name(root: HTMLElement): HTMLInputElement {

    return root.querySelector(
      '#business-name'
    ) as HTMLInputElement;

  }

  beforeEach(async () => {

    session.set({ status: 'anonymous' });

    await TestBed.configureTestingModule({

      imports: [BusinessProfile],

      providers: [

        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        // The business category list is not under test here.
        {
          provide: ProviderCategoryService,
          useValue: { getActiveCategories: () => of([]) }
        },

        {
          provide: API_CONFIG,
          useValue: { baseUrl: base }
        },

        {
          provide: AuthService,
          useValue: {
            state: session.asReadonly()
          }
        }

      ]

    }).compileComponents();

  });

  afterEach(() => {
    http().verify();
  });

  it('loads and renders the authorized business profile', () => {

    authenticate();

    const fixture = createProfile();

    expect(fixture.componentInstance.view().kind)
      .toBe('loading');

    const request = http().expectOne(url);

    expect(request.request.method).toBe('GET');

    request.flush({
      success: true,
      data: profile
    });

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(name(root).value).toBe(profile.businessName);
    expect(name(root).readOnly).toBe(true);

    expect(root.textContent)
      .toContain(profile.providerId);

    expect(root.textContent)
      .toContain(profile.status);

    expect(root.textContent)
      .toContain(profile.version);

    expect(root.textContent)
      .toContain('Test review feedback');

    expect(
      fixture.componentInstance.displayProfile()
        ?.allowedEditFields
    ).toEqual(profile.allowedEditFields);

    expect(root.querySelector('button[type="submit"]'))
      .toBeNull();

  });

  it('does not request anonymous profile data', () => {

    const fixture = createProfile();

    http().expectNone(() => true);

    expect(name(fixture.nativeElement).value)
      .toBe('');

  });

  it('does not request profile data for an administrator', () => {

    authenticate(ROLES.administrator);

    const fixture = createProfile();

    http().expectNone(() => true);

    expect(fixture.componentInstance.view().kind)
      .toBe('unavailable');

  });

  it('does not request data for an expired session', () => {

    authenticate(ROLES.provider, true);

    const fixture = createProfile();

    http().expectNone(() => true);

    expect(fixture.componentInstance.view().kind)
      .toBe('unavailable');

  });

  it('handles a missing profile without enabling registration', () => {

    authenticate();

    const fixture = createProfile();

    http().expectOne(url).flush(
      {},
      {
        status: 404,
        statusText: 'Not Found'
      }
    );

    fixture.detectChanges();

    expect(fixture.componentInstance.view().kind)
      .toBe('not-found');

    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent)
      .toContain('You have not set up your business yet');

    expect(root.querySelector('button[type="submit"]'))
      .toBeNull();

  });

  it('handles authorization failure without private details', () => {

    authenticate();

    const fixture = createProfile();

    http().expectOne(url).flush(
      {
        detail: 'PRIVATE TEST DETAILS'
      },
      {
        status: 403,
        statusText: 'Forbidden'
      }
    );

    fixture.detectChanges();

    expect(fixture.componentInstance.view().kind)
      .toBe('error');

    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent)
      .toContain('You do not have access');

    expect(root.textContent)
      .not.toContain('PRIVATE TEST DETAILS');

    expect(name(root).value).toBe('');

  });

  it('rejects malformed record versions', () => {

    authenticate();

    const fixture = createProfile();

    http().expectOne(url).flush({
      success: true,
      data: {
        ...profile,
        version: 'invalid-version'
      }
    });

    fixture.detectChanges();

    expect(fixture.componentInstance.view().kind)
      .toBe('error');

    expect(name(fixture.nativeElement).value)
      .toBe('');

  });

  it('cancels profile requests after session clearance', () => {

    authenticate();

    const fixture = createProfile();

    const request = http().expectOne(url);

    session.set({ status: 'anonymous' });

    fixture.detectChanges();

    expect(request.cancelled).toBe(true);

    expect(fixture.componentInstance.view().kind)
      .toBe('unavailable');

  });

  it('clears loaded profile information after session clearance', () => {

    authenticate();

    const fixture = createProfile();

    http().expectOne(url).flush({
      success: true,
      data: profile
    });

    fixture.detectChanges();

    session.set({ status: 'anonymous' });

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(name(root).value).toBe('');

    expect(root.textContent)
      .not.toContain(profile.providerId);

    expect(root.textContent)
      .not.toContain('Test review feedback');

    http().expectNone(() => true);

  });

  it('loads the profile in setup mode without enabling mutations', () => {

    authenticate();

    const fixture = createProfile(true);

    http().expectOne(url).flush({
      success: true,
      data: profile
    });

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('h1')?.textContent)
      .toContain('Business Setup');

    expect(root.querySelectorAll('.setup-steps li').length)
      .toBe(3);

    expect(name(root).value)
      .toBe(profile.businessName);

    expect(name(root).readOnly).toBe(true);

    expect(root.querySelector('button[type="submit"]'))
      .toBeNull();

  });

});
