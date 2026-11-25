import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  provideHttpClientTesting,
  HttpTestingController,
} from '@angular/common/http/testing';

import { signal } from '@angular/core';

import { API_CONFIG } from '../../../core/config/api.config';
import { AuthService } from '../../../core/services/auth.service';
import {
  ROLES, type AuthState,
} from '../../../core/models/auth.models';

import { AdminAuditService } from './admin-audit.service';

import {
  AUDIT_ACTIONS,
  AUDIT_TARGETS,
  DEFAULT_AUDIT_QUERY,
  type AdminAuditEvent,
  type AdminAuditQuery,
  validAuditId,
  validAuditUtc,
  validateAuditQuery,
  parseAuditEvent,
  parseAuditPage,
} from './admin-audit.models';

const id = '00000000-0000-4000-8000-000000000001';
const actor = '00000000-0000-4000-8000-000000000002';
const target = '00000000-0000-4000-8000-000000000003';

const event: AdminAuditEvent = {
  auditId: id,
  actorUserId: actor,
  action: 'ReportResolved',
  targetType: 'Report',
  targetId: target,
  createdAt: '2026-11-24T08:00:00.1234567+00:00',
};

const page = {
  items: [event],
  totalCount: 1,
  page: 1,
  pageSize: 20,
};

describe('Audit contracts', () => {
  it('accepts a valid nonempty identifier', () => {
    expect(validAuditId(id)).toBe(true);
  });

  it.each([
    '',
    'invalid',
    '00000000-0000-0000-0000-000000000000',
  ])('rejects invalid identifier %s', value => {
    expect(validAuditId(value)).toBe(false);
  });

  it.each([
    '2026-11-24T08:00:00Z',
    '2026-11-24T08:00:00.1234567+00:00',
  ])('accepts UTC timestamp %s', value => {
    expect(validAuditUtc(value)).toBe(true);
  });

  it.each([
    '2026-11-24',
    '2026-11-24T08:00:00',
    '2026-11-24T08:00:00+05:30',
    '2026-02-30T08:00:00Z',
    '2026-11-24T24:00:00Z',
  ])('rejects invalid UTC timestamp %s', value => {
    expect(validAuditUtc(value)).toBe(false);
  });

  it('accepts the default query', () => {
    expect(() => validateAuditQuery(DEFAULT_AUDIT_QUERY))
      .not.toThrow();
  });

  it('accepts every approved action and target filter', () => {
    for (const action of AUDIT_ACTIONS) {
      expect(() => validateAuditQuery({
        ...DEFAULT_AUDIT_QUERY, action,
      })).not.toThrow();
    }

    for (const targetType of AUDIT_TARGETS) {
      expect(() => validateAuditQuery({
        ...DEFAULT_AUDIT_QUERY, targetType,
      })).not.toThrow();
    }
  });

  it.each([
    { action: 'UnknownAction' },
    { targetType: 'UnknownTarget' },
    { sortBy: 'UnknownSort' },
    { sortDirection: 'invalid' },
    { page: 0 },
    { pageSize: 101 },
    { page: 2147483647, pageSize: 100 },
    { actorUserId: 'invalid' },
    { targetId: 'invalid' },
  ])('rejects invalid filter %j', filter => {
    expect(() => validateAuditQuery({
      ...DEFAULT_AUDIT_QUERY,
      ...filter,
    } as AdminAuditQuery)).toThrow();
  });

  it('rejects reversed UTC ranges', () => {
    expect(() => validateAuditQuery({
      ...DEFAULT_AUDIT_QUERY,
      fromUtc: '2026-11-25T00:00:00Z',
      toUtc: '2026-11-24T00:00:00Z',
    })).toThrow();
  });

  it('rejects reversed submillisecond UTC ranges', () => {
    expect(() => validateAuditQuery({
      ...DEFAULT_AUDIT_QUERY,
      fromUtc: '2026-11-24T00:00:00.0000002Z',
      toUtc: '2026-11-24T00:00:00.0000001+00:00',
    })).toThrow();
  });

  it('accepts equal UTC range endpoints', () => {
    expect(() => validateAuditQuery({
      ...DEFAULT_AUDIT_QUERY,
      fromUtc: '2026-11-24T00:00:00Z',
      toUtc: '2026-11-24T00:00:00+00:00',
    })).not.toThrow();
  });

  it('projects only contracted response fields', () => {
    expect(parseAuditEvent({
      ...event,
      correlationId: 'internal-correlation',
      reason: 'private-reason',
    })).toEqual(event);
  });

  it('allows a nullable target identifier', () => {
    expect(parseAuditEvent({
      ...event, targetId: null,
    }).targetId).toBeNull();
  });

  it('preserves valid historical action codes', () => {
    expect(parseAuditEvent({
      ...event, action: 'HistoricalAction',
    }).action).toBe('HistoricalAction');
  });

  it('rejects invalid event identifiers', () => {
    expect(() => parseAuditEvent({
      ...event, actorUserId: 'invalid',
    })).toThrow();
  });

  it('rejects private control characters in action codes', () => {
    expect(() => parseAuditEvent({
      ...event, action: 'bad\ncode',
    })).toThrow();
  });

  it('parses a direct audit page', () => {
    expect(parseAuditPage(page)).toEqual(page);
  });

  it('rejects duplicate audit records', () => {
    expect(() => parseAuditPage({
      ...page,
      totalCount: 2,
      items: [event, event],
    })).toThrow();
  });

  it('rejects invalid page counts', () => {
    expect(() => parseAuditPage({
      ...page, totalCount: 0,
    })).toThrow();
  });

  it('supports a genuine empty page', () => {
    expect(parseAuditPage({
      ...page, items: [], totalCount: 0,
    }).items).toEqual([]);
  });
});

describe('Audit HTTP service', () => {
  const base = 'https://localhost:7120/api/v1/admin/audit-events';

  let service: AdminAuditService;
  let http: HttpTestingController;

  const session = signal<AuthState>({ status: 'anonymous' });

  beforeEach(() => {
    session.set({
      status: 'authenticated',
      user: {
        userId: actor,
        fullName: 'Test Administrator',
        email: 'admin@example.invalid',
        role: ROLES.administrator,
        isEmailVerified: true,
      },
      accessTokenExpiresAt: Date.now() + 60000,
      refreshTokenExpiresAt: Date.now() + 120000,
    });

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: API_CONFIG,
          useValue: { baseUrl: 'https://localhost:7120/api' },
        },
        {
          provide: AuthService,
          useValue: {
            state: session.asReadonly(),
            currentState: () => session(),
          },
        },
      ],
    });

    service = TestBed.inject(AdminAuditService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses only GET with supported default parameters', () => {
    const next = vi.fn();

    service.getAuditEvents(DEFAULT_AUDIT_QUERY)
      .subscribe(next);

    const req = http.expectOne(r => r.url === base);

    expect(req.request.method).toBe('GET');
    expect(req.request.body).toBeNull();
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('pageSize')).toBe('20');
    expect(req.request.params.get('sortBy')).toBe('CreatedAt');
    expect(req.request.params.get('sortDirection')).toBe('desc');
    expect(req.request.params.has('actorUserId')).toBe(false);

    req.flush(page);

    expect(next).toHaveBeenCalledWith(page);
  });

  it('sends all supported filters without extra fields', () => {
    const query: AdminAuditQuery = {
      ...DEFAULT_AUDIT_QUERY,
      actorUserId: actor,
      action: 'ReportResolved',
      targetType: 'Report',
      targetId: target,
      fromUtc: '2026-11-24T00:00:00Z',
      toUtc: '2026-11-25T00:00:00Z',
      sortBy: 'Action',
      sortDirection: 'asc',
    };

    const next = vi.fn();
    service.getAuditEvents(query).subscribe(next);

    const req = http.expectOne(r => r.url === base);

    for (const [key, value] of Object.entries(query)) {
      expect(req.request.params.get(key)).toBe(String(value));
    }

    expect(req.request.params.keys().length).toBe(10);

    req.flush(page);
    expect(next).toHaveBeenCalledWith(page);
  });

  it('blocks anonymous requests', () => {
    session.set({ status: 'anonymous' });

    const error = vi.fn();

    service.getAuditEvents(DEFAULT_AUDIT_QUERY)
      .subscribe({ error });

    expect(error).toHaveBeenCalledOnce();
    http.expectNone(() => true);
  });

  it('rejects invalid queries before HTTP', () => {
    const error = vi.fn();

    service.getAuditEvents({
      ...DEFAULT_AUDIT_QUERY,
      pageSize: 101,
    }).subscribe({ error });

    expect(error).toHaveBeenCalledOnce();
    http.expectNone(() => true);
  });

  it('rejects a mismatched response page', () => {
    const error = vi.fn();

    service.getAuditEvents(DEFAULT_AUDIT_QUERY)
      .subscribe({ error });

    http.expectOne(r => r.url === base)
      .flush({ ...page, page: 2 });

    expect(error).toHaveBeenCalledOnce();
  });

  it('rejects a mismatched actor filter response', () => {
    const error = vi.fn();

    service.getAuditEvents({
      ...DEFAULT_AUDIT_QUERY,
      actorUserId: target,
    }).subscribe({ error });

    http.expectOne(r => r.url === base).flush(page);

    expect(error).toHaveBeenCalledOnce();
  });

  it('rejects a mismatched action filter response', () => {
    const error = vi.fn();

    service.getAuditEvents({
      ...DEFAULT_AUDIT_QUERY,
      action: 'ReportDismissed',
    }).subscribe({ error });

    http.expectOne(r => r.url === base).flush(page);

    expect(error).toHaveBeenCalledOnce();
  });

  it('rejects responses after logout', () => {
    const next = vi.fn();
    const error = vi.fn();

    service.getAuditEvents(DEFAULT_AUDIT_QUERY)
      .subscribe({ next, error });

    const req = http.expectOne(r => r.url === base);

    session.set({ status: 'anonymous' });
    req.flush(page);

    expect(next).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledOnce();
  });

  it.each([401, 403])(
    'propagates authorized API rejection %s without retry',
    status => {
      const error = vi.fn();

      service.getAuditEvents(DEFAULT_AUDIT_QUERY)
        .subscribe({ error });

      http.expectOne(r => r.url === base).flush(
        {},
        { status, statusText: 'Access denied' },
      );

      expect(error).toHaveBeenCalledOnce();
      http.expectNone(r => r.url === base);
    },
  );

  it('does not retry temporary service failure automatically', () => {
    const error = vi.fn();

    service.getAuditEvents(DEFAULT_AUDIT_QUERY)
      .subscribe({ error });

    http.expectOne(r => r.url === base).flush(
      {},
      { status: 503, statusText: 'Unavailable' },
    );

    expect(error).toHaveBeenCalledOnce();
    http.expectNone(r => r.url === base);
  });
});