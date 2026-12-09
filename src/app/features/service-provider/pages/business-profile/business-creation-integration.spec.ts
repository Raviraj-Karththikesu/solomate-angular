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

import { API_CONFIG } from '../../../../core/config/api.config';
import { AuthService } from '../../../../core/services/auth.service';

import {
  ROLES,
  type AuthState
} from '../../../../core/models/auth.models';

import { BusinessProfile } from './business-profile';

describe('Business profile creation integration', () => {

  const base = 'https://localhost:7120/api';

  const url = `${base}/v1/provider/me`;

  const accountUrl = `${base}/v1/provider/account`;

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

  const profile = {

    providerId,
    businessName: 'Test business',
    description: 'Test description',
    status: 'Draft',
    version: 'AAAAAAAAAAA=',
    allowedEditFields: ['businessName', 'description'],
    reviewFeedback: null

  };

  function authenticate(
    role: typeof ROLES.provider |
      typeof ROLES.administrator = ROLES.provider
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

      accessTokenExpiresAt: Date.now() + 60000,
      refreshTokenExpiresAt: Date.now() + 120000

    });

  }

  function http() {
    return TestBed.inject(HttpTestingController);
  }

  function open() {

    const fixture =
      TestBed.createComponent(BusinessProfile);

    fixture.componentRef.setInput('setupMode', true);

    fixture.detectChanges();

    return fixture;

  }

  function missing() {

    http().expectOne({

      url,
      method: 'GET'

    }).flush({}, {

      status: 404,
      statusText: 'Not Found'

    });

  }

  function ready() {

    authenticate();

    const fixture = open();

    missing();

    http().expectOne({

      url: accountUrl,
      method: 'GET'

    }).flush({

      success: true,
      data: account

    });

    fixture.detectChanges();

    return fixture;

  }

  function fill(
    fixture: ReturnType<typeof open>,
    name = profile.businessName,
    description = profile.description
  ) {

    const root = fixture.nativeElement as HTMLElement;

    const nameInput =
      root.querySelector('#business-name') as HTMLInputElement;

    const descriptionInput =
      root.querySelector('#business-description') as HTMLTextAreaElement;

    nameInput.value = name;

    nameInput.dispatchEvent(new Event('input'));

    descriptionInput.value = description;

    descriptionInput.dispatchEvent(new Event('input'));

    fixture.detectChanges();

  }

  function expectPost() {

    return http().expectOne({

      url,
      method: 'POST'

    });

  }

  beforeEach(() => {

    session.set({ status: 'anonymous' });

    TestBed.configureTestingModule({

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

    });

  });

  afterEach(() => {
    http().verify();
  });

  it('verifies account eligibility and creates a draft through the actual button', () => {

    const fixture = ready();

    const root = fixture.nativeElement as HTMLElement;

    const nameInput =
      root.querySelector('#business-name') as HTMLInputElement;

    expect(nameInput.readOnly).toBe(false);

    fill(fixture);

    const button =
      root.querySelector('#create-business-draft') as HTMLButtonElement;

    expect(button.disabled).toBe(false);

    button.click();

    const request = expectPost();

    expect(request.request.body).toEqual({

      businessName: profile.businessName,
      description: profile.description

    });

    request.flush({

      success: true,
      data: profile

    }, {
      status: 201,
      statusText: 'Created'
    });

    fixture.detectChanges();

    expect(fixture.componentInstance.creation()?.phase)
      .toBe('saved');

    expect(fixture.componentInstance.displayProfile()?.providerId)
      .toBe(providerId);

    expect(root.textContent)
      .toContain('Business draft saved');

    expect(root.querySelector('#create-business-draft'))
      .toBeNull();

    expect(nameInput.readOnly).toBe(true);

    http().expectNone(() => true);

  });

  it('omits an empty optional description', () => {

    const fixture = ready();

    fill(fixture, profile.businessName, '');

    fixture.componentInstance.createDraft();

    const request = expectPost();

    expect(request.request.body).toEqual({

      businessName: profile.businessName

    });

    request.flush({

      success: true,
      data: {
        ...profile,
        description: null
      }

    });

    expect(fixture.componentInstance.creation()?.phase)
      .toBe('saved');

  });

  it('does not enable duplicate registration for an existing profile', () => {

    authenticate();

    const fixture = open();

    http().expectOne(url).flush({

      success: true,
      data: profile

    });

    fixture.detectChanges();

    expect(fixture.componentInstance.canCreate()).toBe(false);

    fixture.componentInstance.createDraft();

    http().expectNone(() => true);

  });

  it('rejects an account response for a different user', () => {

    authenticate();

    const fixture = open();

    missing();

    http().expectOne(accountUrl).flush({

      success: true,

      data: {
        ...account,
        userId: providerId
      }

    });

    fixture.detectChanges();

    expect(fixture.componentInstance.view().kind)
      .toBe('error');

    expect(fixture.componentInstance.canEnter()).toBe(false);

    fixture.componentInstance.createDraft();

    http().expectNone(() => true);

  });

  it('blocks registration when account verification is forbidden', () => {

    authenticate();

    const fixture = open();

    missing();

    http().expectOne(accountUrl).flush({}, {

      status: 403,
      statusText: 'Forbidden'

    });

    fixture.detectChanges();

    expect(fixture.componentInstance.canEnter()).toBe(false);

    fixture.componentInstance.createDraft();

    http().expectNone(() => true);

  });

  it('does not interpret a service outage as profile absence', () => {

    authenticate();

    const fixture = open();

    http().expectOne(url).flush({}, {

      status: 503,
      statusText: 'Unavailable'

    });

    fixture.detectChanges();

    expect(fixture.componentInstance.view().kind)
      .toBe('error');

    fixture.componentInstance.createDraft();

    http().expectNone(() => true);

  });

  it('prevents duplicate POST during and after creation', () => {

    const fixture = ready();

    fill(fixture);

    const component = fixture.componentInstance;

    component.createDraft();
    component.createDraft();

    expectPost().flush({

      success: true,
      data: profile

    });

    component.createDraft();

    http().expectNone(() => true);

  });

  it('blocks invalid business name and oversized description', () => {

    const fixture = ready();

    fill(fixture, '   ');

    expect(fixture.componentInstance.canCreate()).toBe(false);

    fixture.componentInstance.createDraft();

    fill(fixture, profile.businessName, 'a'.repeat(2001));

    expect(fixture.componentInstance.canCreate()).toBe(false);

    fixture.componentInstance.createDraft();

    http().expectNone(() => true);

  });

  it('preserves form input after HTTP 400', () => {

    const fixture = ready();

    fill(fixture);

    fixture.componentInstance.createDraft();

    expectPost().flush({

      detail: 'PRIVATE TEST DETAIL'

    }, {
      status: 400,
      statusText: 'Bad Request'
    });

    fixture.detectChanges();

    expect(fixture.componentInstance.canEnter()).toBe(true);

    expect(fixture.componentInstance.fieldValue('businessName'))
      .toBe(profile.businessName);

    expect(fixture.componentInstance.notice())
      .not.toContain('PRIVATE TEST DETAIL');

    http().expectNone(() => true);

  });

  it('blocks HTTP 409 replay and explicitly reloads an existing profile', () => {

    const fixture = ready();

    fill(fixture);

    const component = fixture.componentInstance;

    component.createDraft();

    expectPost().flush({}, {

      status: 409,
      statusText: 'Conflict'

    });

    fixture.detectChanges();

    expect(component.creation()?.phase)
      .toBe('blocked');

    component.createDraft();

    http().expectNone(() => true);

    const root = fixture.nativeElement as HTMLElement;

    const reload =
      root.querySelector('#reload-business-profile') as HTMLButtonElement;

    reload.click();

    fixture.detectChanges();

    http().expectOne({

      url,
      method: 'GET'

    }).flush({

      success: true,
      data: profile

    });

    fixture.detectChanges();

    expect(component.displayProfile()?.providerId)
      .toBe(providerId);

    expect(component.canCreate()).toBe(false);

    component.createDraft();

    http().expectNone(() => true);

  });

  it('requires explicit reload after uncertain HTTP 503 results', () => {

    const fixture = ready();

    fill(fixture);

    fixture.componentInstance.createDraft();

    expectPost().flush({}, {

      status: 503,
      statusText: 'Unavailable'

    });

    expect(fixture.componentInstance.creation()?.phase)
      .toBe('blocked');

    fixture.componentInstance.createDraft();

    http().expectNone(() => true);

  });

  it('blocks malformed or unexpected creation responses', () => {

    const fixture = ready();

    fill(fixture);

    fixture.componentInstance.createDraft();

    expectPost().flush({

      success: true,

      data: {
        ...profile,
        status: 'Approved',
        version: 'invalid'
      }

    });

    expect(fixture.componentInstance.creation()?.phase)
      .toBe('blocked');

    expect(fixture.componentInstance.displayProfile())
      .toBeNull();

  });

  it('cancels pending creation and clears form data on logout', () => {

    const fixture = ready();

    fill(fixture);

    fixture.componentInstance.createDraft();

    const request = expectPost();

    session.set({ status: 'anonymous' });

    fixture.detectChanges();

    expect(request.cancelled).toBe(true);

    expect(fixture.componentInstance.creation())
      .toBeNull();

    expect(fixture.componentInstance.fieldValue('businessName'))
      .toBe('');

    expect(fixture.componentInstance.canCreate())
      .toBe(false);

  });

  it('clears created profile information when the session ends', () => {

    const fixture = ready();

    fill(fixture);

    fixture.componentInstance.createDraft();

    expectPost().flush({

      success: true,
      data: profile

    });

    session.set({ status: 'anonymous' });

    fixture.detectChanges();

    expect(fixture.componentInstance.displayProfile())
      .toBeNull();

    expect(fixture.componentInstance.creation())
      .toBeNull();

    expect(fixture.nativeElement.textContent)
      .not.toContain(providerId);

  });

  it.each(['anonymous', 'administrator'] as const)(
    'blocks registration for %s sessions',
    role => {

      if (role === 'administrator') {
        authenticate(ROLES.administrator);
      }

      const fixture = open();

      expect(fixture.componentInstance.canEnter()).toBe(false);

      fixture.componentInstance.createDraft();

      http().expectNone(() => true);

    }
  );

});
