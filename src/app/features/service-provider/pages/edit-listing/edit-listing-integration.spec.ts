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
import { AuthService } from '../../../../core/services/auth.service';

import {
  ROLES,
  type AuthState
} from '../../../../core/models/auth.models';

import { EditListing } from './edit-listing';

describe('Edit Listing PATCH integration', () => {

  const base = 'https://localhost:7120/api/v1';

  const listingId =
    '11111111-1111-4111-8111-111111111111';

  const providerId =
    '22222222-2222-4222-8222-222222222222';

  const categoryId =
    '33333333-3333-4333-8333-333333333333';

  const otherId =
    '44444444-4444-4444-8444-444444444444';

  const url = `${base}/provider/listings/${listingId}`;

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

  const listing = {
    listingId,
    providerId,
    categoryId,
    title: 'Original listing',
    listingType: 'Test experience',
    description: 'Original description',
    locationLabel: 'Original location',
    priceMin: 100,
    priceMax: 200,
    currencyCode: 'LKR',
    status: 'Draft',
    version: 'AAAAAAAAAAA=',
    reviewFeedback: null,
    updatedAt: '2026-11-01T10:00:00Z'
  };

  const updated = {
    ...listing,
    title: 'Updated listing',
    version: 'AAAAAAAAAAE=',
    updatedAt: '2026-11-01T11:00:00Z'
  };

  function authenticate(
    role: typeof ROLES.provider |
      typeof ROLES.administrator = ROLES.provider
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

  function route(id = listingId) {
    return `/service-provider/my-listings/${id}/edit`;
  }

  async function open() {

    const harness =
      await RouterTestingHarness.create(route());

    const component =
      harness.routeDebugElement!.componentInstance as EditListing;

    return { harness, component };

  }

  function load(
    record = listing,
    requestedId = listingId
  ) {

    http().expectOne(
      `${base}/provider/listings/${requestedId}`
    ).flush({
      success: true,
      data: record
    });

    http().expectOne(
      `${base}/provider/me`
    ).flush({
      success: true,
      data: profile
    });

    http().expectOne(
      `${base}/service-categories`
    ).flush({
      success: true,
      data: categories
    });

  }

  async function ready() {

    authenticate();

    const context = await open();

    load();

    context.harness.detectChanges();

    return context;

  }

  function changeTitle(component: EditListing) {

    component.form.controls.title
      .setValue('Updated listing');

    component.form.markAsDirty();

  }

  function expectPatch() {

    return http().expectOne(request =>
      request.url === url &&
      request.method === 'PATCH'
    );

  }

  function respond(
    record = updated
  ) {

    expectPatch().flush({
      success: true,
      data: record
    });

  }

  beforeEach(() => {

    session.set({ status: 'anonymous' });

    TestBed.configureTestingModule({

      imports: [EditListing],

      providers: [

        provideRouter([{
          path: 'service-provider/my-listings/:listingId/edit',
          component: EditListing
        }]),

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

  it('loads the owned draft and blocks unchanged updates', async () => {

    const { component } = await ready();

    expect(component.form.enabled).toBe(true);

    expect(component.form.controls.title.value)
      .toBe('Original listing');

    expect(component.canSave).toBe(false);

    component.saveDraft();

    http().expectNone(() => true);

  });

  it('saves changed fields through the actual save button', async () => {

    const { harness, component } = await ready();

    changeTitle(component);

    harness.detectChanges();

    const button =
      harness.routeNativeElement!.querySelector(
        '#save-listing'
      ) as HTMLButtonElement;

    expect(button.disabled).toBe(false);

    button.click();

    const request = expectPatch();

    expect(request.request.body).toEqual({
      expectedVersion: listing.version,
      title: 'Updated listing'
    });

    request.flush({
      success: true,
      data: updated
    });

    harness.detectChanges();

    expect(component.mutation.kind).toBe('saved');

    expect(component.displayListing()?.version)
      .toBe(updated.version);

    expect(component.form.disabled).toBe(true);

    expect(harness.routeNativeElement!.textContent)
      .toContain('Draft changes saved successfully');

  });

  it('prevents duplicate saves during and after PATCH', async () => {

    const { component } = await ready();

    changeTitle(component);

    component.saveDraft();
    component.saveDraft();

    respond();

    component.saveDraft();

    http().expectNone(() => true);

  });

  it('validates changed minimum against retained maximum', async () => {

    const { component } = await ready();

    component.form.controls.priceMin.setValue(300);

    expect(component.canSave).toBe(false);

    component.saveDraft();

    http().expectNone(() => true);

  });

  it('blocks clearing a persisted price', async () => {

    const { component } = await ready();

    component.form.controls.priceMin.setValue(null);

    expect(component.canSave).toBe(false);

    expect(component.editErrors)
      .toContain('Minimum price clearing is unavailable.');

    component.saveDraft();

    http().expectNone(() => true);

  });

  it('blocks clearing an existing description', async () => {

    const { component } = await ready();

    component.form.controls.description.setValue('');

    expect(component.canSave).toBe(false);

    component.saveDraft();

    http().expectNone(() => true);

  });

  it('sends zero as a changed price without clearing other fields', async () => {

    const { component } = await ready();

    component.form.controls.priceMin.setValue(0);

    component.saveDraft();

    const request = expectPatch();

    expect(request.request.body).toEqual({
      expectedVersion: listing.version,
      priceMin: 0
    });

    request.flush({
      success: true,
      data: {
        ...listing,
        priceMin: 0,
        version: updated.version
      }
    });

    expect(component.mutation.kind).toBe('saved');

  });

  it('blocks stale saves after HTTP 409 and loads a fresh version explicitly', async () => {

    const { harness, component } = await ready();

    changeTitle(component);

    component.saveDraft();

    expectPatch().flush(
      {},
      { status: 409, statusText: 'Conflict' }
    );

    harness.detectChanges();

    expect(component.mutation.kind).toBe('blocked');

    expect(component.form.disabled).toBe(true);

    component.saveDraft();

    http().expectNone(() => true);

    const button =
      harness.routeNativeElement!.querySelector(
        '#reload-listing'
      ) as HTMLButtonElement;

    button.click();

    harness.detectChanges();

    load(updated);

    harness.detectChanges();

    expect(component.displayListing()?.version)
      .toBe(updated.version);

    expect(component.form.controls.title.value)
      .toBe(updated.title);

    expect(component.canSave).toBe(false);

    component.form.controls.title
      .setValue('Fresh edit');

    component.saveDraft();

    const request = expectPatch();

    expect(request.request.body).toEqual({
      expectedVersion: updated.version,
      title: 'Fresh edit'
    });

    request.flush({
      success: true,
      data: {
        ...updated,
        title: 'Fresh edit',
        version: 'AAAAAAAAAAI='
      }
    });

    expect(component.mutation.kind).toBe('saved');

  });

  it('preserves local edits after HTTP 400', async () => {

    const { component } = await ready();

    changeTitle(component);

    component.saveDraft();

    expectPatch().flush(
      { detail: 'PRIVATE TEST MESSAGE' },
      { status: 400, statusText: 'Bad Request' }
    );

    expect(component.mutation.kind).toBe('error');

    expect(component.form.enabled).toBe(true);

    expect(component.form.controls.title.value)
      .toBe('Updated listing');

    expect(component.notice)
      .not.toContain('PRIVATE TEST MESSAGE');

    http().expectNone(() => true);

  });

  it('requires reload after an uncertain HTTP 503 outcome', async () => {

    const { component } = await ready();

    changeTitle(component);

    component.saveDraft();

    expectPatch().flush(
      {},
      { status: 503, statusText: 'Unavailable' }
    );

    component.saveDraft();

    expect(component.mutation.kind).toBe('blocked');

    http().expectNone(() => true);

  });

  it('rejects an updated response for a different owner', async () => {

    const { component } = await ready();

    changeTitle(component);

    component.saveDraft();

    respond({
      ...updated,
      providerId: otherId
    });

    expect(component.mutation.kind).toBe('blocked');

  });

  it('rejects a successful mutation response with a stale version', async () => {

    const { component } = await ready();

    changeTitle(component);

    component.saveDraft();

    respond({
      ...updated,
      version: listing.version
    });

    expect(component.mutation.kind).toBe('blocked');

  });

  it('blocks editing published records', async () => {

    authenticate();

    const { harness, component } = await open();

    load({
      ...listing,
      status: 'Published'
    });

    harness.detectChanges();

    expect(component.canEdit).toBe(false);

    component.saveDraft();

    http().expectNone(() => true);

  });

  it.each(['anonymous', 'administrator'] as const)(
    'blocks requests for %s sessions',
    async role => {

      if (role === 'administrator') {
        authenticate(ROLES.administrator);
      }

      const { component } = await open();

      expect(component.canSave).toBe(false);

      component.saveDraft();

      http().expectNone(() => true);

    }
  );

  it('cancels an in-flight save and clears data after logout', async () => {

    const { harness, component } = await ready();

    changeTitle(component);

    component.saveDraft();

    const request = expectPatch();

    session.set({ status: 'anonymous' });

    harness.detectChanges();

    expect(request.cancelled).toBe(true);

    expect(component.displayListing()).toBeNull();

    expect(component.form.controls.title.value).toBe('');

    expect(component.form.disabled).toBe(true);

  });

  it('cancels a stale save when navigating to a different record', async () => {

    const { harness, component } = await ready();

    changeTitle(component);

    component.saveDraft();

    const request = expectPatch();

    const next =
      await harness.navigateByUrl(
        route(otherId),
        EditListing
      );

    harness.detectChanges();

    expect(request.cancelled).toBe(true);

    load({
      ...listing,
      listingId: otherId,
      title: 'Different listing'
    }, otherId);

    harness.detectChanges();

    expect(next.displayListing()?.listingId)
      .toBe(otherId);

    expect(next.form.controls.title.value)
      .toBe('Different listing');

    expect(next.mutation.kind).toBe('idle');

  });

  it('clears confirmed save information after session clearance', async () => {

    const { harness, component } = await ready();

    changeTitle(component);

    component.saveDraft();

    respond();

    expect(component.mutation.kind).toBe('saved');

    session.set({ status: 'anonymous' });

    harness.detectChanges();

    expect(component.displayListing()).toBeNull();

    expect(component.mutation.kind).toBe('idle');

    expect(harness.routeNativeElement!.textContent)
      .not.toContain('Updated listing');

  });

});
