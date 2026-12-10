import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';

import {
  provideHttpClient
} from '@angular/common/http';

import {
  provideHttpClientTesting,
  HttpTestingController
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

import { ProviderDashboard } from './dashboard';

describe('Provider dashboard API integration', () => {

  const base = 'https://localhost:7120/api';
  const url = `${base}/v1/provider/dashboard/summary`;
  const listingsUrl = `${base}/v1/provider/listings`;
  const notificationsUrl = `${base}/v1/provider/notifications`;

  function listing(title: string, status: string, updatedAt: string) {
    return {
      listingId: crypto.randomUUID(),
      providerId: '22222222-2222-4222-8222-222222222222',
      categoryId: '44444444-4444-4444-8444-444444444444',
      listingType: 'Food tour',
      title,
      description: null,
      locationLabel: null,
      priceMin: null,
      priceMax: null,
      currencyCode: null,
      status,
      version: 'AAAAAAAAB9E=',
      reviewFeedback: null,
      updatedAt
    };
  }

  const session = signal<AuthState>({
    status: 'anonymous'
  });

  const summary = {
    providerId: '22222222-2222-4222-8222-222222222222',
    businessName: 'Test heritage business',
    profileStatus: 'Approved',
    totalListings: 12,
    publishedListings: 5,
    draftListings: 2,
    changesRequestedListings: 1,
    pendingReviewListings: 4,
    rejectedListings: 0,
    archivedListings: 0,
    unpublishedListings: 0
  };

  function authenticate(
    role: typeof ROLES.provider | typeof ROLES.administrator
      = ROLES.provider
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
      accessTokenExpiresAt: Date.now() + 60000,
      refreshTokenExpiresAt: Date.now() + 120000
    });

  }

  function http() {
    return TestBed.inject(HttpTestingController);
  }

  function createDashboard() {

    const fixture =
      TestBed.createComponent(ProviderDashboard);

    fixture.detectChanges();

    return fixture;

  }

  function values(root: HTMLElement) {

    return Array.from(
      root.querySelectorAll('.stat-information strong')
    ).map(value => value.textContent?.trim());

  }

  beforeEach(async () => {

    session.set({ status: 'anonymous' });

    await TestBed.configureTestingModule({

      imports: [ProviderDashboard],

      providers: [

        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),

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

  it('loads and displays actual summary values', () => {

    authenticate();

    const fixture = createDashboard();

    expect(fixture.componentInstance.view().kind)
      .toBe('loading');

    const request = http().expectOne(url);

    expect(request.request.method).toBe('GET');

    request.flush({
      success: true,
      data: summary
    });

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(values(root))
      .toEqual(['12', '5', '4', '3']);

    expect(root.textContent)
      .toContain('Test heritage business');

    expect(root.textContent)
      .toContain('Business status: Approved');

    http().expectOne(
      request => request.url === listingsUrl
    ).flush({
      success: true,
      data: {
        items: [
          listing('Older listing', 'Draft', '2026-11-01T10:00:00Z'),
          listing('Newest listing', 'Published', '2026-12-01T10:00:00Z')
        ],
        page: 1,
        pageSize: 20,
        totalCount: 2
      }
    });

    http().expectOne(notificationsUrl).flush([
      {
        id: 'n1',
        kind: 'listing',
        targetId: '33333333-3333-4333-8333-333333333333',
        title: 'Newest listing',
        decision: 'Approved',
        message: 'Looks good',
        createdAt: '2026-12-02T10:00:00Z'
      }
    ]);

    fixture.detectChanges();

    const rows = Array.from(
      root.querySelectorAll('.listing-row .listing-title')
    ).map(cell => cell.textContent?.trim());

    expect(rows).toEqual(['Newest listing', 'Older listing']);
    expect(
      Array.from(root.querySelectorAll('.status-pill'))
        .map(pill => pill.textContent?.trim())
    ).toEqual(['Published', 'Draft']);
    expect(root.querySelectorAll('.update-item').length).toBe(1);
    expect(root.querySelectorAll('.action-link').length).toBe(4);

  });

  it('shows a safe message when the listings request fails', () => {

    authenticate();

    const fixture = createDashboard();

    http().expectOne(url).flush({ success: true, data: summary });

    http().expectOne(
      request => request.url === listingsUrl
    ).flush({}, { status: 500, statusText: 'Server Error' });

    http().expectOne(notificationsUrl).flush([]);

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).toContain('Your listings could not be loaded.');
    expect(root.textContent).toContain('No review decisions yet.');

  });

  it('does not request data for an anonymous session', () => {

    const fixture = createDashboard();

    http().expectNone(() => true);

    expect(values(fixture.nativeElement))
      .toEqual(['—', '—', '—', '—']);

  });

  it('does not request data for an administrator', () => {

    authenticate(ROLES.administrator);

    const fixture = createDashboard();

    http().expectNone(() => true);

    expect(fixture.componentInstance.view().kind)
      .toBe('unavailable');

  });

  it('displays a safe authorization error', () => {

    authenticate();

    const fixture = createDashboard();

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

    const root = fixture.nativeElement as HTMLElement;

    expect(values(root))
      .toEqual(['—', '—', '—', '—']);

    expect(root.textContent)
      .toContain('You do not have access to dashboard data.');

    expect(root.textContent)
      .not.toContain('PRIVATE TEST DETAILS');

  });

  it('points a provider without a business to Business setup', () => {

    authenticate();

    const fixture = createDashboard();

    http().expectOne(url).flush(
      { title: 'Not Found' },
      { status: 404, statusText: 'Not Found' }
    );

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.needsSetup()).toBe(true);
    expect(root.textContent)
      .toContain('You have not set up your business yet.');
    expect(root.querySelector(
      'a[href="/service-provider/business-profile/setup"]'
    )).not.toBeNull();

  });

  it('rejects malformed dashboard statistics', () => {

    authenticate();

    const fixture = createDashboard();

    http().expectOne(url).flush({
      success: true,
      data: {
        ...summary,
        totalListings: -1
      }
    });

    fixture.detectChanges();

    expect(fixture.componentInstance.view().kind)
      .toBe('error');

    expect(values(fixture.nativeElement))
      .toEqual(['—', '—', '—', '—']);

  });

  it('cancels an in-flight request after session clearance', () => {

    authenticate();

    const fixture = createDashboard();

    const request = http().expectOne(url);

    session.set({ status: 'anonymous' });

    fixture.detectChanges();

    expect(request.cancelled).toBe(true);

    expect(fixture.componentInstance.view().kind)
      .toBe('unavailable');

  });

  it('removes previously displayed data after session clearance', () => {

    authenticate();

    const fixture = createDashboard();

    http().expectOne(url).flush({
      success: true,
      data: summary
    });

    fixture.detectChanges();

    const pending = [
      http().expectOne(request => request.url === listingsUrl),
      http().expectOne(notificationsUrl)
    ];

    session.set({ status: 'anonymous' });

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(values(root))
      .toEqual(['—', '—', '—', '—']);

    expect(root.textContent)
      .not.toContain('Test heritage business');

    expect(pending.every(request => request.cancelled)).toBe(true);

    http().expectNone(() => true);

  });

});
