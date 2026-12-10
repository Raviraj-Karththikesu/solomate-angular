import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';

import { API_CONFIG } from '../../../core/config/api.config';
import { AuthService } from '../../../core/services/auth.service';
import {
  ROLES,
  type AuthState,
} from '../../../core/models/auth.models';

import { AdminDashboardService } from './admin-dashboard.service';
import { DETAIL_KEYS, parseDashboardSummary } from './admin-dashboard.models';

describe('Dashboard response validation', () => {
  it.each([0, 1, 125, 2147483647])(
    'accepts valid user count %s',
    (totalUsers) => {
      expect(parseDashboardSummary({
        success: true,
        data: { totalUsers },
      })).toEqual({ totalUsers, pendingProviders: 0, pendingListings: 0, openReports: 0, suspendedUsers: 0 });
    },
  );

  it.each([
    -1, 1.5, '12', null, undefined,
    NaN, Infinity, 2147483648,
  ])('rejects invalid count %s', (totalUsers) => {
    expect(() => parseDashboardSummary({
      success: true,
      data: { totalUsers },
    })).toThrow();
  });

  it.each([
    null,
    {},
    { success: false, data: { totalUsers: 12 } },
    { success: true, data: null },
    { success: true },
  ])('rejects invalid envelope %o', (body) => {
    expect(() => parseDashboardSummary(body)).toThrow();
  });
});

describe('AdminDashboardService', () => {
  const url =
    'https://localhost:7120/api/v1/admin/dashboard/summary';

  let state: AuthState;
  let service: AdminDashboardService;
  let http: HttpTestingController;

  beforeEach(() => {
    state = {
      status: 'authenticated',
      user: {
        userId: '00000000-0000-4000-8000-000000000001',
        fullName: 'Test Administrator',
        email: 'admin@example.invalid',
        role: ROLES.administrator,
        isEmailVerified: true,
      },
      accessTokenExpiresAt: Date.now() + 60000,
      refreshTokenExpiresAt: Date.now() + 120000,
    };

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: API_CONFIG,
          useValue: {
            baseUrl: 'https://localhost:7120/api',
          },
        },
        {
          provide: AuthService,
          useValue: { currentState: () => state },
        },
      ],
    });

    service = TestBed.inject(AdminDashboardService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the exact approved GET endpoint', () => {
    const next = vi.fn();
    service.getSummary().subscribe(next);

    const request = http.expectOne(url);
    expect(request.request.method).toBe('GET');

    request.flush({
      success: true,
      data: { totalUsers: 42 },
    });

    expect(next).toHaveBeenCalledWith({
      totalUsers: 42,
      pendingProviders: 0, pendingListings: 0, openReports: 0, suspendedUsers: 0,
    });
  });

  it('does not fabricate zero when the request fails', () => {
    const next = vi.fn();
    const error = vi.fn();

    service.getSummary().subscribe({ next, error });

    http.expectOne(url).flush(null, {
      status: 503,
      statusText: 'Service Unavailable',
    });

    expect(next).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledOnce();
  });

  it('rejects malformed success responses', () => {
    const error = vi.fn();

    service.getSummary().subscribe({ error });

    http.expectOne(url).flush({
      success: true,
      data: { totalUsers: -1 },
    });

    expect(error).toHaveBeenCalledOnce();
  });

  it('does not issue an anonymous request', () => {
    state = { status: 'anonymous' };

    const error = vi.fn();
    service.getSummary().subscribe({ error });

    http.expectNone(url);
    expect(error).toHaveBeenCalledOnce();
  });

  it('does not issue a provider request', () => {
    if (state.status === 'authenticated') {
      state = {
        ...state,
        user: { ...state.user, role: ROLES.provider },
      };
    }

    const error = vi.fn();
    service.getSummary().subscribe({ error });

    http.expectNone(url);
    expect(error).toHaveBeenCalledOnce();
  });
  it('reads the waiting-work counts and ignores bad ones', () => {
    expect(parseDashboardSummary({
      success: true,
      data: { totalUsers: 9, pendingProviders: 2, pendingListings: 3, openReports: -4, suspendedUsers: 'x' },
    })).toEqual({ totalUsers: 9, pendingProviders: 2, pendingListings: 3, openReports: 0, suspendedUsers: 0 });
  });
});describe('Dashboard detail figures', () => {
  const details = Object.fromEntries(DETAIL_KEYS.map((key, i) => [key, i]));

  it('keeps the extra figures when a newer server sends all of them', () => {
    expect(parseDashboardSummary({ success: true, data: { totalUsers: 5, ...details } }))
      .toMatchObject({ totalUsers: 5, details });
  });

  it('ignores the extra figures when any of them is missing or invalid', () => {
    expect(parseDashboardSummary({ success: true, data: { totalUsers: 5, ...details, activePlaces: -1 } }))
      .not.toHaveProperty('details');
    expect(parseDashboardSummary({ success: true, data: { totalUsers: 5, travelers: 2 } }))
      .not.toHaveProperty('details');
  });
});
