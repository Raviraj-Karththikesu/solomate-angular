import {
  provideHttpClient,
} from '@angular/common/http';

import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';

import { TestBed } from '@angular/core/testing';

import { API_CONFIG } from '../../../core/config/api.config';
import { AuthService } from '../../../core/services/auth.service';

import {
  ROLES,
  type AuthState,
} from '../../../core/models/auth.models';

import {
  canSuspendTraveler,
  createSuspensionRequest,
  isValidUserVersion,
  parseUserDetail,
  type AdminUserDetail,
} from './admin-users.models';

import { AdminUsersService } from './admin-users.service';

const adminId = '00000000-0000-4000-8000-000000000001';
const userId = '00000000-0000-4000-8000-000000000002';

const version = 'AAAAAAAAAAE=';
const nextVersion = 'AAAAAAAAAAI=';

const traveler: AdminUserDetail = {
  userId,
  fullName: 'Test Traveler',
  role: 'Traveler',
  isActive: true,
  isEmailVerified: true,
  createdAt: '2026-11-24T08:00:00Z',
  updatedAt: null,
  version,
};

function envelope(data: unknown = traveler) {
  return {
    success: true,
    data,
  };
}

describe('Administration user detail contracts', () => {
  it('parses verified user details', () => {
    expect(parseUserDetail(envelope()))
      .toEqual(traveler);
  });

  it('accepts a canonical eight-byte Base64 version', () => {
    expect(isValidUserVersion(version)).toBe(true);
  });

  it.each([
    '',
    'AQ==',
    'not-base64',
    'AAAAAAAAAAAA',
    'AAAAAAAAAAF=',
    null,
  ])('rejects invalid or noncanonical version %s', value => {
    expect(isValidUserVersion(value)).toBe(false);
  });

  it('rejects malformed email verification status', () => {
    expect(() => parseUserDetail(envelope({
      ...traveler,
      isEmailVerified: 'true',
    }))).toThrow();
  });

  it('rejects malformed update timestamps', () => {
    expect(() => parseUserDetail(envelope({
      ...traveler,
      updatedAt: 'invalid',
    }))).toThrow();
  });

  it('does not retain uncontracted private fields', () => {
    expect(parseUserDetail(envelope({
      ...traveler,
      email: 'private@example.invalid',
      passwordHash: 'private',
    }))).toEqual(traveler);
  });

  it('permits an eligible active traveler', () => {
    expect(canSuspendTraveler(traveler, adminId)).toBe(true);
  });

  it('rejects administrator targets', () => {
    expect(canSuspendTraveler({
      ...traveler,
      role: 'SystemAdministrator',
    }, adminId)).toBe(false);
  });

  it('permits an active service provider', () => {
    expect(canSuspendTraveler({
      ...traveler,
      role: 'ServiceProvider',
    }, adminId)).toBe(true);
  });

  it('rejects inactive targets', () => {
    expect(canSuspendTraveler({
      ...traveler,
      isActive: false,
    }, adminId)).toBe(false);
  });

  it('rejects self suspension', () => {
    expect(canSuspendTraveler(traveler, userId)).toBe(false);
  });

  it.each(['', '   ', 'a'.repeat(1001)])(
    'rejects invalid suspension reasons',
    reason => {
      expect(() => createSuspensionRequest(
        traveler,
        adminId,
        reason,
      )).toThrow();
    },
  );

  it('uses only the approved suspension fields', () => {
    expect(createSuspensionRequest(
      traveler,
      adminId,
      '  Reviewed account  ',
    )).toEqual({
      targetStatus: 'Restricted',
      reason: 'Reviewed account',
      expectedVersion: version,
    });
  });
});

describe('Administration user detail HTTP contracts', () => {
  const url =
    'https://localhost:7120/api/v1/admin/users/' + userId;

  let session: AuthState;
  let http: HttpTestingController;
  let service: AdminUsersService;

  beforeEach(() => {
    session = {
      status: 'authenticated',
      user: {
        userId: adminId,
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

  it('uses the approved user detail GET endpoint', () => {
    const next = vi.fn();

    service.getUserById(userId).subscribe(next);

    const request = http.expectOne(url);

    expect(request.request.method).toBe('GET');

    request.flush(envelope());

    expect(next).toHaveBeenCalledWith(traveler);
  });

  it('rejects a mismatched user detail response', () => {
    const error = vi.fn();

    service.getUserById(userId).subscribe({ error });

    http.expectOne(url).flush(envelope({
      ...traveler,
      userId: adminId,
    }));

    expect(error).toHaveBeenCalledOnce();
  });

  it('rejects invalid route identifiers before HTTP', () => {
    const error = vi.fn();

    service.getUserById('../users').subscribe({ error });

    http.expectNone(() => true);

    expect(error).toHaveBeenCalledOnce();
  });

  it('blocks anonymous detail requests', () => {
    session = { status: 'anonymous' };

    const error = vi.fn();

    service.getUserById(userId).subscribe({ error });

    http.expectNone(() => true);

    expect(error).toHaveBeenCalledOnce();
  });

  it('uses PATCH with the exact suspension request', () => {
    const next = vi.fn();

    service.suspendTraveler(traveler, 'Reviewed')
      .subscribe(next);

    const request = http.expectOne(url + '/status');

    expect(request.request.method).toBe('PATCH');

    expect(request.request.body).toEqual({
      targetStatus: 'Restricted',
      reason: 'Reviewed',
      expectedVersion: version,
    });

    const suspended = {
      ...traveler,
      isActive: false,
      version: nextVersion,
    };

    request.flush(envelope(suspended));

    expect(next).toHaveBeenCalledWith(suspended);
  });

  it('blocks anonymous suspension requests', () => {
    session = { status: 'anonymous' };

    const error = vi.fn();

    service.suspendTraveler(traveler, 'Reviewed')
      .subscribe({ error });

    http.expectNone(() => true);

    expect(error).toHaveBeenCalledOnce();
  });

  it('blocks provider actors before mutation HTTP', () => {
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

    service.suspendTraveler(traveler, 'Reviewed')
      .subscribe({ error });

    http.expectNone(() => true);

    expect(error).toHaveBeenCalledOnce();
  });

  it('blocks protected targets before mutation HTTP', () => {
    const error = vi.fn();

    service.suspendTraveler({
      ...traveler,
      role: 'SystemAdministrator',
    }, 'Reviewed').subscribe({ error });

    http.expectNone(() => true);

    expect(error).toHaveBeenCalledOnce();
  });

  it('preserves conflict errors without automatic mutation retry', () => {
    const error = vi.fn();
    const next = vi.fn();

    service.suspendTraveler(traveler, 'Reviewed')
      .subscribe({ next, error });

    http.expectOne(url + '/status').flush(null, {
      status: 409,
      statusText: 'Conflict',
    });

    http.expectNone(url + '/status');

    expect(next).not.toHaveBeenCalled();

    expect(error).toHaveBeenCalledOnce();

    expect(error.mock.calls[0][0].status).toBe(409);
  });

  it('rejects an unchanged mutation version', () => {
    const error = vi.fn();

    service.suspendTraveler(traveler, 'Reviewed')
      .subscribe({ error });

    http.expectOne(url + '/status').flush(envelope({
      ...traveler,
      isActive: false,
    }));

    expect(error).toHaveBeenCalledOnce();
  });

  it('rejects an active-status mutation response', () => {
    const error = vi.fn();

    service.suspendTraveler(traveler, 'Reviewed')
      .subscribe({ error });

    http.expectOne(url + '/status').flush(envelope({
      ...traveler,
      version: nextVersion,
    }));

    expect(error).toHaveBeenCalledOnce();
  });

  it('rejects a mismatched mutation target', () => {
    const error = vi.fn();

    service.suspendTraveler(traveler, 'Reviewed')
      .subscribe({ error });

    http.expectOne(url + '/status').flush(envelope({
      ...traveler,
      userId: adminId,
      isActive: false,
      version: nextVersion,
    }));

    expect(error).toHaveBeenCalledOnce();
  });
});