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
import { ROLES, type AuthState } from '../../../../core/models/auth.models';
import { AuthService } from '../../../../core/services/auth.service';

import { CreateListing } from './create-listing';

describe('Create Listing draft UI integration', () => {

  const base = 'https://localhost:7120/api/v1';
  const url = `${base}/provider/listings`;

  const categoryId =
    '33333333-3333-4333-8333-333333333333';

  const providerId =
    '22222222-2222-4222-8222-222222222222';

  const listingId =
    '11111111-1111-4111-8111-111111111111';

  const session = signal<AuthState>({
    status: 'anonymous'
  });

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

  const created = {
    listingId,
    providerId,
    categoryId,
    title: 'Test draft',
    listingType: 'Test experience',
    description: null,
    locationLabel: null,
    priceMin: 100.25,
    priceMax: 200,
    currencyCode: 'LKR',
    status: 'Draft',
    version: 'AAAAAAAAAAA=',
    reviewFeedback: null,
    updatedAt: '2026-11-01T10:00:00Z'
  };

  function authenticate(
    role: typeof ROLES.provider | typeof ROLES.administrator
      = ROLES.provider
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

      accessTokenExpiresAt: Date.now() + 60000,
      refreshTokenExpiresAt: Date.now() + 120000

    });

  }

  function http() {
    return TestBed.inject(HttpTestingController);
  }

  function create() {

    const fixture =
      TestBed.createComponent(CreateListing);

    fixture.detectChanges();

    return fixture;

  }

  function eligibility(status = 'Approved') {

    http().expectOne(
      `${base}/provider/me`
    ).flush({
      success: true,
      data: { ...profile, status }
    });

    http().expectOne(
      `${base}/service-categories`
    ).flush({
      success: true,
      data: categories
    });

  }

  function readyDraft() {

    authenticate();

    const fixture = create();

    eligibility();

    fixture.detectChanges();

    const component = fixture.componentInstance;

    component.selectCategory(categoryId);
    component.continueToDetails();

    component.updateDraft('title', 'Test draft');
    component.updateDraft('listingType', 'Test experience');
    component.updateDraft('priceMin', '100.25');
    component.updateDraft('priceMax', '200');
    component.updateDraft('currencyCode', 'LKR');

    fixture.detectChanges();

    return fixture;

  }

  function respondCreated(data = created) {

    http().expectOne(url).flush(
      {
        success: true,
        data
      },
      {
        status: 201,
        statusText: 'Created'
      }
    );

  }

  beforeEach(() => {

    session.set({ status: 'anonymous' });

    TestBed.configureTestingModule({

      imports: [CreateListing],

      providers: [

        provideRouter([]),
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
    // A saved draft opens "Add the location and photos", which loads the
    // places to choose from and the draft's photos.
    for (const request of http().match(r =>
      r.method === 'GET' &&
      (r.url.endsWith('/provider/places') || r.url.endsWith('/media'))
    )) {
      request.flush([]);
    }
    http().verify();
  });

  it('loads business eligibility and categories', () => {

    authenticate();

    const fixture = create();

    expect(fixture.componentInstance.eligibility().kind)
      .toBe('loading');

    eligibility();

    fixture.detectChanges();

    expect(fixture.componentInstance.liveEligible())
      .toBe(true);

    expect(fixture.nativeElement.textContent)
      .toContain('Test category');

  });

  it('blocks creation for an unapproved business', () => {

    authenticate();

    const fixture = create();

    eligibility('Draft');

    fixture.detectChanges();

    fixture.componentInstance.selectCategory(categoryId);
    fixture.componentInstance.continueToDetails();
    fixture.componentInstance.saveDraft();

    expect(fixture.componentInstance.canCreate())
      .toBe(false);

    http().expectNone(url);

  });

  it('does not request data anonymously', () => {

    const fixture = create();

    fixture.componentInstance.saveDraft();

    http().expectNone(() => true);

  });

  it('does not request data for administrators', () => {

    authenticate(ROLES.administrator);

    const fixture = create();

    expect(fixture.componentInstance.liveEligible())
      .toBe(false);

    http().expectNone(() => true);

  });

  it('blocks invalid decimal precision before POST', () => {

    const fixture = readyDraft();
    const component = fixture.componentInstance;

    component.updateDraft('priceMin', '100.123');

    expect(component.canSave()).toBe(false);

    component.saveDraft();

    http().expectNone(url);

  });

  it('creates a draft through the form submit button', () => {

    const fixture = readyDraft();
    const component = fixture.componentInstance;

    const button = fixture.nativeElement.querySelector(
      'button[type="submit"]'
    ) as HTMLButtonElement;

    expect(button.disabled).toBe(false);

    button.click();

    const request = http().expectOne(url);

    expect(request.request.method).toBe('POST');

    expect(request.request.body).toEqual({
      categoryId,
      title: 'Test draft',
      listingType: 'Test experience',
      description: null,
      locationLabel: null,
      priceMin: 100.25,
      priceMax: 200,
      currencyCode: 'LKR'
    });

    request.flush(
      { success: true, data: created },
      { status: 201, statusText: 'Created' }
    );

    fixture.detectChanges();

    expect(component.savedListing()?.listingId)
      .toBe(listingId);

    expect(fixture.nativeElement.textContent)
      .toContain('Draft created successfully');

    expect(fixture.nativeElement.querySelector(
      `a[href="/service-provider/my-listings/${listingId}"]`
    )).not.toBeNull();

    expect(fixture.nativeElement.querySelector(
      'button[type="submit"]'
    )).toBeNull();

    // The saved draft offers its location and photos straight away.
    expect(fixture.nativeElement.querySelector(
      '.place-media-step app-listing-place-media'
    )).not.toBeNull();
    expect(fixture.nativeElement.textContent)
      .toContain('Add the location and photos');

  });

  it('blocks duplicate clicks during and after creation', () => {

    const fixture = readyDraft();
    const component = fixture.componentInstance;

    component.saveDraft();
    component.saveDraft();

    respondCreated();

    component.saveDraft();

    http().expectNone(url);

    expect(component.saveView().kind).toBe('saved');

  });

  it('preserves draft values after validation failure', () => {

    const fixture = readyDraft();
    const component = fixture.componentInstance;

    component.saveDraft();

    http().expectOne(url).flush(
      { detail: 'PRIVATE TEST DETAILS' },
      { status: 400, statusText: 'Bad Request' }
    );

    fixture.detectChanges();

    expect(component.saveView().kind).toBe('error');

    expect(component.draft().title)
      .toBe('Test draft');

    expect(fixture.nativeElement.textContent)
      .not.toContain('PRIVATE TEST DETAILS');

    http().expectNone(url);

  });

  it('blocks repeat creation after an uncertain response', () => {

    const fixture = readyDraft();
    const component = fixture.componentInstance;

    component.saveDraft();

    http().expectOne(url).flush(
      {},
      { status: 503, statusText: 'Unavailable' }
    );

    component.saveDraft();

    expect(component.saveView().kind).toBe('blocked');

    http().expectNone(url);

  });

  it('rejects a created record belonging to another provider', () => {

    const fixture = readyDraft();
    const component = fixture.componentInstance;

    component.saveDraft();

    respondCreated({
      ...created,
      providerId: '99999999-9999-4999-8999-999999999999'
    });

    expect(component.savedListing()).toBeNull();
    expect(component.saveView().kind).toBe('blocked');

  });

  it('rejects a malformed created record version', () => {

    const fixture = readyDraft();
    const component = fixture.componentInstance;

    component.saveDraft();

    respondCreated({
      ...created,
      version: 'invalid'
    });

    expect(component.savedListing()).toBeNull();
    expect(component.saveView().kind).toBe('blocked');

  });

  it('cancels pending creation and clears data on logout', () => {

    const fixture = readyDraft();
    const component = fixture.componentInstance;

    component.saveDraft();

    const request = http().expectOne(url);

    session.set({ status: 'anonymous' });

    fixture.detectChanges();

    expect(request.cancelled).toBe(true);

    expect(component.draft().title).toBe('');
    expect(component.selectedCategoryId()).toBe('');
    expect(component.liveEligible()).toBe(false);

    expect(fixture.nativeElement.querySelector(
      'button[type="submit"]'
    )).toBeNull();

  });

  it('does not retain successful creation data after logout', () => {

    const fixture = readyDraft();
    const component = fixture.componentInstance;

    component.saveDraft();

    respondCreated();

    session.set({ status: 'anonymous' });

    fixture.detectChanges();

    expect(component.savedListing()).toBeNull();

    expect(fixture.nativeElement.textContent)
      .not.toContain('Test draft');

  });

});
