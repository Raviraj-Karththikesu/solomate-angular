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

import {
  DEFAULT_USER_QUERY,
  parseUserPage,
  validateUserQuery,
} from './admin-users.models';

import { AdminUsersService } from './admin-users.service';

const traveler = {
  userId: '00000000-0000-4000-8000-000000000001',
  fullName: 'Test Traveler',
  role: 'Traveler',
  isActive: true,
  createdAt: '2026-11-24T08:00:00Z',
};

function envelope(items: unknown[] = [traveler]) {
  return {
    success: true,
    data: {
      items,
      totalCount: items.length,
      page: 1,
      pageSize: 20,
    },
  };
}

describe('User management response validation', () => {
  it('parses the approved user envelope', () => {
    expect(parseUserPage(envelope()).items)
      .toEqual([traveler]);
  });

  it('accepts a genuine empty page', () => {
    expect(parseUserPage(envelope([])).totalCount).toBe(0);
  });

  it('rejects unsuccessful envelopes', () => {
    expect(() => parseUserPage({
      ...envelope(),
      success: false,
    })).toThrow();
  });

  it('rejects a missing data object', () => {
    expect(() => parseUserPage({
      success: true,
    })).toThrow();
  });

  it('rejects invalid user identifiers', () => {
    expect(() => parseUserPage(envelope([
      { ...traveler, userId: 'invalid-id' },
    ]))).toThrow();
  });

  it('rejects unsupported user roles', () => {
    expect(() => parseUserPage(envelope([
      { ...traveler, role: 'Unknown' },
    ]))).toThrow();
  });

  it('rejects non-boolean account status', () => {
    expect(() => parseUserPage(envelope([
      { ...traveler, isActive: 'true' },
    ]))).toThrow();
  });

  it('rejects duplicate user identifiers', () => {
    expect(() => parseUserPage(
      envelope([traveler, traveler]),
    )).toThrow();
  });

  it('rejects negative pagination totals', () => {
    const response = envelope();

    response.data.totalCount = -1;

    expect(() => parseUserPage(response)).toThrow();
  });

  it('does not retain uncontracted private fields', () => {
    const result = parseUserPage(envelope([
      {
        ...traveler,
        passwordHash: 'private-test-value',
        email: 'private@example.invalid',
      },
    ]));

    expect(result.items[0]).toEqual(traveler);
  });

  it.each([0, -1, 101, 1.5])(
    'rejects invalid page size %s',
    pageSize => {
      expect(() => validateUserQuery({
        ...DEFAULT_USER_QUERY,
        pageSize,
      })).toThrow();
    },
  );
});

describe('AdminUsersService', () => {
  const url =
    'https://localhost:7120/api/v1/admin/users';

  let session: AuthState;
  let service: AdminUsersService;
  let http: HttpTestingController;

  beforeEach(() => {
    session = {
      status: 'authenticated',
      user: {
        userId: '00000000-0000-4000-8000-000000000002',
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
          useValue: {
            currentState: () => session,
          },
        },
      ],
    });

    service = TestBed.inject(AdminUsersService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('GETs the approved user list with pagination', () => {
    const next = vi.fn();

    service.getUsers(DEFAULT_USER_QUERY).subscribe(next);

    const req = http.expectOne(r => r.url === url);

    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('pageSize')).toBe('20');
    expect(req.request.params.get('sort')).toBe('newest');

    req.flush(envelope());

    expect(next).toHaveBeenCalledOnce();
  });

  it('transmits supported search and filter values', () => {
    service.getUsers({
      ...DEFAULT_USER_QUERY,
      search: '  Test Traveler  ',
      role: 'Traveler',
      isActive: false,
      sort: 'oldest',
    }).subscribe();

    const req = http.expectOne(r => r.url === url);

    expect(req.request.params.get('search'))
      .toBe('Test Traveler');

    expect(req.request.params.get('role'))
      .toBe('Traveler');

    expect(req.request.params.get('isActive'))
      .toBe('false');

    expect(req.request.params.get('sort'))
      .toBe('oldest');

    req.flush(envelope());
  });

  it('omits unused optional filters', () => {
    service.getUsers({
      ...DEFAULT_USER_QUERY,
      search: '   ',
    }).subscribe();

    const req = http.expectOne(r => r.url === url);

    expect(req.request.params.has('search')).toBe(false);
    expect(req.request.params.has('role')).toBe(false);
    expect(req.request.params.has('isActive')).toBe(false);

    req.flush(envelope());
  });

  it('rejects invalid pagination before sending HTTP', () => {
    const error = vi.fn();

    service.getUsers({
      ...DEFAULT_USER_QUERY,
      page: 0,
    }).subscribe({ error });

    http.expectNone(r => r.url === url);

    expect(error).toHaveBeenCalledOnce();
  });

  it('prevents anonymous user list requests', () => {
    session = { status: 'anonymous' };

    const error = vi.fn();

    service.getUsers(DEFAULT_USER_QUERY)
      .subscribe({ error });

    http.expectNone(r => r.url === url);

    expect(error).toHaveBeenCalledOnce();
  });

  it('prevents provider access to user management', () => {
    if (session.status === 'authenticated') {
      session = {
        ...session,
        user: {
          ...session.user,
          role: ROLES.provider,
        },
      };
    }

    const error = vi.fn();

    service.getUsers(DEFAULT_USER_QUERY)
      .subscribe({ error });

    http.expectNone(r => r.url === url);

    expect(error).toHaveBeenCalledOnce();
  });

  it('propagates HTTP errors without fabricated data', () => {
    const next = vi.fn();
    const error = vi.fn();

    service.getUsers(DEFAULT_USER_QUERY)
      .subscribe({ next, error });

    http.expectOne(r => r.url === url).flush(null, {
      status: 503,
      statusText: 'Service Unavailable',
    });

    expect(next).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledOnce();
  });

  it('rejects a response for an unexpected page', () => {
    const error = vi.fn();

    service.getUsers(DEFAULT_USER_QUERY)
      .subscribe({ error });

    const response = envelope();
    response.data.page = 2;

    http.expectOne(r => r.url === url).flush(response);

    expect(error).toHaveBeenCalledOnce();
  });

  it('rejects malformed successful responses', () => {
    const error = vi.fn();

    service.getUsers(DEFAULT_USER_QUERY)
      .subscribe({ error });

    http.expectOne(r => r.url === url).flush({
      success: true,
      data: null,
    });

    expect(error).toHaveBeenCalledOnce();
  });
});