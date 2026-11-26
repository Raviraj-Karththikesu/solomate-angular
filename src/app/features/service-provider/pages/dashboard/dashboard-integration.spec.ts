import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';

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

    session.set({ status: 'anonymous' });

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(values(root))
      .toEqual(['—', '—', '—', '—']);

    expect(root.textContent)
      .not.toContain('Test heritage business');

    http().expectNone(() => true);

  });

});
