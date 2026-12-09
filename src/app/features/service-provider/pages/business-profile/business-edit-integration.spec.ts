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

import type {
  ProviderProfile
} from '../../models/provider-profile.model';

import { BusinessProfile } from './business-profile';

describe('Business profile PATCH UI integration', () => {

  const base = 'https://localhost:7120/api';
  const url = `${base}/v1/provider/me`;

  const session = signal<AuthState>({
    status: 'anonymous'
  });

  const profile: ProviderProfile = {
    providerId: '22222222-2222-4222-8222-222222222222',
    businessName: 'Original business',
    description: 'Original description',
    status: 'Draft',
    version: 'AAAAAAAAAAA=',
    allowedEditFields: ['businessName', 'description'],
    reviewFeedback: null
  };

  const updated: ProviderProfile = {
    ...profile,
    businessName: 'Updated business',
    version: 'AAAAAAAAAAE='
  };

  function http() {
    return TestBed.inject(HttpTestingController);
  }

  function authenticate() {

    session.set({

      status: 'authenticated',

      user: {
        userId: '11111111-1111-4111-8111-111111111111',
        fullName: 'Test provider',
        email: 'provider@example.invalid',
        role: ROLES.provider,
        isEmailVerified: true
      },

      accessTokenExpiresAt: Date.now() + 60000,
      refreshTokenExpiresAt: Date.now() + 120000

    });

  }

  function load(record: ProviderProfile = profile) {

    http().expectOne({
      url,
      method: 'GET'
    }).flush({
      success: true,
      data: record
    });

  }

  function ready(
    record: ProviderProfile = profile,
    setupMode = false
  ) {

    authenticate();

    const fixture = TestBed.createComponent(BusinessProfile);

    fixture.componentRef.setInput('setupMode', setupMode);

    fixture.detectChanges();

    load(record);

    fixture.detectChanges();

    return fixture;

  }

  function fill(
    fixture: ReturnType<typeof ready>,
    field: 'businessName' | 'description',
    value: string
  ) {

    const selector = field === 'businessName'
      ? '#business-name'
      : '#business-description';

    const element = fixture.nativeElement.querySelector(
      selector
    ) as HTMLInputElement | HTMLTextAreaElement;

    element.value = value;

    element.dispatchEvent(new Event('input'));

    fixture.detectChanges();

  }

  function begin(fixture: ReturnType<typeof ready>) {

    fixture.componentInstance.startProfileEdit();
    fixture.detectChanges();

  }

  function changeName(fixture: ReturnType<typeof ready>) {

    begin(fixture);
    fill(fixture, 'businessName', updated.businessName);

  }

  function patch() {

    return http().expectOne({
      url,
      method: 'PATCH'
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

  it('opens editing and saves changed fields through actual buttons', () => {

    const fixture = ready();
    const root = fixture.nativeElement as HTMLElement;

    const input = root.querySelector(
      '#business-name'
    ) as HTMLInputElement;

    expect(input.readOnly).toBe(true);

    (
      root.querySelector('#edit-business-profile') as HTMLButtonElement
    ).click();

    fixture.detectChanges();

    expect(input.readOnly).toBe(false);

    fill(fixture, 'businessName', updated.businessName);

    const button = root.querySelector(
      '#save-business-profile'
    ) as HTMLButtonElement;

    expect(button.disabled).toBe(false);

    button.click();

    const request = patch();

    expect(request.request.body).toEqual({
      expectedVersion: profile.version,
      businessName: updated.businessName
    });

    request.flush({
      success: true,
      data: updated
    });

    fixture.detectChanges();

    expect(input.readOnly).toBe(true);

    expect(fixture.componentInstance.displayProfile()?.version)
      .toBe(updated.version);

    expect(root.textContent)
      .toContain('Business profile changes saved successfully');

  });

  it('supports approved correction fields in ChangesRequested status', () => {

    const record: ProviderProfile = {
      ...profile,
      status: 'ChangesRequested',
      allowedEditFields: ['description']
    };

    const fixture = ready(record);

    begin(fixture);

    expect(fixture.componentInstance.canEditField('businessName'))
      .toBe(false);

    expect(fixture.componentInstance.canEditField('description'))
      .toBe(true);

    fill(fixture, 'businessName', 'Unauthorized name');

    fill(fixture, 'description', 'Corrected description');

    fixture.componentInstance.saveProfileChanges();

    const request = patch();

    expect(request.request.body).toEqual({
      expectedVersion: profile.version,
      description: 'Corrected description'
    });

    request.flush({
      success: true,
      data: {
        ...record,
        description: 'Corrected description',
        version: updated.version
      }
    });

    expect(fixture.componentInstance.edit()?.phase)
      .toBe('saved');

  });

  it.each([
    'Approved',
    'PendingReview',
    'Rejected',
    'Suspended'
  ] as const)(
    'blocks editing for %s profiles',
    status => {

      const fixture = ready({
        ...profile,
        status
      });

      expect(fixture.componentInstance.canStartEdit())
        .toBe(false);

      fixture.componentInstance.startProfileEdit();
      fixture.componentInstance.saveProfileChanges();

      http().expectNone(() => true);

    }
  );

  it('blocks editing when no supported fields are permitted', () => {

    const fixture = ready({
      ...profile,
      allowedEditFields: ['status', 'providerId']
    });

    expect(fixture.componentInstance.canStartEdit())
      .toBe(false);

    fixture.componentInstance.saveProfileChanges();

    http().expectNone(() => true);

  });

  it('blocks unchanged updates and cancels local edits safely', () => {

    const fixture = ready();

    begin(fixture);

    expect(fixture.componentInstance.canSaveProfile())
      .toBe(false);

    fixture.componentInstance.saveProfileChanges();

    fill(fixture, 'businessName', updated.businessName);

    fixture.componentInstance.cancelProfileEdit();

    fixture.detectChanges();

    expect(fixture.componentInstance.fieldValue('businessName'))
      .toBe(profile.businessName);

    expect(fixture.componentInstance.edit()).toBeNull();

    http().expectNone(() => true);

  });

  it('rejects blank names, oversized descriptions and clearing', () => {

    const fixture = ready();

    begin(fixture);

    fill(fixture, 'businessName', '   ');

    expect(fixture.componentInstance.canSaveProfile())
      .toBe(false);

    fill(fixture, 'businessName', profile.businessName);

    fill(fixture, 'description', '');

    expect(fixture.componentInstance.canSaveProfile())
      .toBe(false);

    fill(fixture, 'description', 'a'.repeat(2001));

    expect(fixture.componentInstance.canSaveProfile())
      .toBe(false);

    fixture.componentInstance.saveProfileChanges();

    http().expectNone(() => true);

  });

  it('prevents duplicate PATCH and uses the latest version for a new edit', () => {

    const fixture = ready();

    changeName(fixture);

    const component = fixture.componentInstance;

    component.saveProfileChanges();
    component.saveProfileChanges();

    patch().flush({
      success: true,
      data: updated
    });

    component.saveProfileChanges();

    http().expectNone(() => true);

    begin(fixture);

    fill(fixture, 'description', 'New description');

    component.saveProfileChanges();

    const request = patch();

    expect(request.request.body).toEqual({
      expectedVersion: updated.version,
      description: 'New description'
    });

    request.flush({
      success: true,
      data: {
        ...updated,
        description: 'New description',
        version: 'AAAAAAAAAAI='
      }
    });

    expect(component.edit()?.phase).toBe('saved');

  });

  it('preserves editable input after HTTP 400', () => {

    const fixture = ready();

    changeName(fixture);

    fixture.componentInstance.saveProfileChanges();

    patch().flush({
      detail: 'PRIVATE TEST DETAIL'
    }, {
      status: 400,
      statusText: 'Bad Request'
    });

    fixture.detectChanges();

    expect(fixture.componentInstance.edit()?.phase)
      .toBe('editing');

    expect(fixture.componentInstance.fieldValue('businessName'))
      .toBe(updated.businessName);

    expect(fixture.componentInstance.notice())
      .not.toContain('PRIVATE TEST DETAIL');

    http().expectNone(() => true);

  });

  it('blocks HTTP 409 replay and explicitly loads a new version', () => {

    const fixture = ready();

    changeName(fixture);

    const component = fixture.componentInstance;

    component.saveProfileChanges();

    patch().flush({}, {
      status: 409,
      statusText: 'Conflict'
    });

    fixture.detectChanges();

    expect(component.edit()?.phase).toBe('blocked');

    component.saveProfileChanges();

    http().expectNone(() => true);

    (
      fixture.nativeElement.querySelector(
        '#reload-business-edit'
      ) as HTMLButtonElement
    ).click();

    fixture.detectChanges();

    load(updated);

    fixture.detectChanges();

    expect(component.displayProfile()?.version)
      .toBe(updated.version);

    expect(component.edit()).toBeNull();

    begin(fixture);

    fill(fixture, 'businessName', 'Fresh change');

    component.saveProfileChanges();

    const request = patch();

    expect(request.request.body).toEqual({
      expectedVersion: updated.version,
      businessName: 'Fresh change'
    });

    request.flush({
      success: true,
      data: {
        ...updated,
        businessName: 'Fresh change',
        version: 'AAAAAAAAAAI='
      }
    });

    expect(component.edit()?.phase).toBe('saved');

  });

  it('blocks uncertain HTTP 503 outcomes without retry', () => {

    const fixture = ready();

    changeName(fixture);

    fixture.componentInstance.saveProfileChanges();

    patch().flush({}, {
      status: 503,
      statusText: 'Unavailable'
    });

    expect(fixture.componentInstance.edit()?.phase)
      .toBe('blocked');

    fixture.componentInstance.saveProfileChanges();

    http().expectNone(() => true);

  });

  it('rejects mutation responses for another provider', () => {

    const fixture = ready();

    changeName(fixture);

    fixture.componentInstance.saveProfileChanges();

    patch().flush({
      success: true,
      data: {
        ...updated,
        providerId: '33333333-3333-4333-8333-333333333333'
      }
    });

    expect(fixture.componentInstance.edit()?.phase)
      .toBe('blocked');

  });

  it('rejects mutation responses with the old version', () => {

    const fixture = ready();

    changeName(fixture);

    fixture.componentInstance.saveProfileChanges();

    patch().flush({
      success: true,
      data: {
        ...updated,
        version: profile.version
      }
    });

    expect(fixture.componentInstance.edit()?.phase)
      .toBe('blocked');

  });

  it('cancels in-flight editing and clears local data after logout', () => {

    const fixture = ready();

    changeName(fixture);

    fixture.componentInstance.saveProfileChanges();

    const request = patch();

    session.set({ status: 'anonymous' });

    fixture.detectChanges();

    expect(request.cancelled).toBe(true);

    expect(fixture.componentInstance.edit()).toBeNull();

    expect(fixture.componentInstance.displayProfile())
      .toBeNull();

    expect(fixture.componentInstance.fieldValue('businessName'))
      .toBe('');

  });

  it('keeps existing profiles read-only in Business Setup mode', () => {

    const fixture = ready(profile, true);

    expect(fixture.componentInstance.canStartEdit())
      .toBe(false);

    fixture.componentInstance.startProfileEdit();
    fixture.componentInstance.saveProfileChanges();

    http().expectNone(() => true);

  });

});