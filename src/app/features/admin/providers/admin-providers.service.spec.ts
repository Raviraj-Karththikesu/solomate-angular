import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { API_CONFIG } from '../../../core/config/api.config';
import { AuthService } from '../../../core/services/auth.service';
import { ROLES, type AuthState } from '../../../core/models/auth.models';
import { AdminProvidersService } from './admin-providers.service';
import {
  DEFAULT_PROVIDER_QUERY, parseProvider, parseProviderPage, validateProviderQuery,
  validProviderVersion, createProviderReview, canReviewProvider, type AdminProvider,
  type ProviderDecision,
} from './admin-providers.models';
const provider: AdminProvider = {
  providerId: '00000000-0000-4000-8000-000000000001', businessName: 'Test Business',
  status: 'PendingReview', updatedAt: '2026-11-24T08:00:00Z', version: 'AAAAAAAAAAE=',
};
const page = { items: [provider], totalCount: 1, page: 1, pageSize: 20 };
describe('Provider contracts', () => {
  it('parses direct DTO', () => expect(parseProvider(provider)).toEqual(provider));
  it('parses direct page', () => expect(parseProviderPage(page)).toEqual(page));
  it('accepts empty page', () => expect(parseProviderPage({ ...page, items: [], totalCount: 0 }).items).toEqual([]));
  it('rejects envelope', () => expect(() => parseProviderPage({ success: true, data: page })).toThrow());
  it('rejects duplicates', () => expect(() => parseProviderPage({ ...page, items: [provider, provider], totalCount: 2 })).toThrow());
  it('rejects invalid ID', () => expect(() => parseProvider({ ...provider, providerId: 'bad' })).toThrow());
  it('rejects unknown status', () => expect(() => parseProvider({ ...provider, status: 'Unknown' })).toThrow());
  it('rejects bad date', () => expect(() => parseProvider({ ...provider, updatedAt: 'bad' })).toThrow());
  it('discards private extra fields', () => expect(parseProvider({ ...provider, privateDocument: 'test' })).toEqual(provider));
  it.each(['AQ==', 'AAAAAAAAAAF=', '', null])('rejects bad version %s', v => expect(validProviderVersion(v)).toBe(false));
  it('accepts eight-byte version', () => expect(validProviderVersion(provider.version)).toBe(true));
  it('rejects excessive search', () => expect(() => validateProviderQuery({ ...DEFAULT_PROVIDER_QUERY, search: 'a'.repeat(151) })).toThrow());
  it.each([0, 101, 1.5])('rejects page size %s', pageSize => expect(() => validateProviderQuery({ ...DEFAULT_PROVIDER_QUERY, pageSize })).toThrow());
  it('rejects offset overflow', () => expect(() => validateProviderQuery({ ...DEFAULT_PROVIDER_QUERY, page: 2147483647 })).toThrow());
  it.each(['Draft', 'Approved', 'ChangesRequested', 'Rejected', 'Suspended'] as const)('blocks review of %s', status => expect(canReviewProvider({ ...provider, status })).toBe(false));
  it.each(['', '  ', 'a'.repeat(1001)])('rejects invalid reason', reason => expect(() => createProviderReview(provider, 'Rejected', reason)).toThrow());
  it('allows approval with a reason only', () => {
    expect(createProviderReview(provider, 'Approved', ' Verified ')).toEqual({ decision: 'Approved', reason: 'Verified', expectedVersion: provider.version });
    expect(() => createProviderReview(provider, 'Approved', '  ')).toThrow();
  });
  it.each(['Rejected', 'ChangesRequested', 'Approved'] as const)('builds exact %s request', decision => expect(createProviderReview(provider, decision, ' Reviewed ')).toEqual({ decision, reason: 'Reviewed', expectedVersion: provider.version }));
});
describe('Provider HTTP contracts', () => {
  const url = 'https://localhost:7120/api/v1/admin/provider-profiles';
  let session: AuthState;
  let service: AdminProvidersService;
  let http: HttpTestingController;
  beforeEach(() => {
    session = { status: 'authenticated', user: { userId: '00000000-0000-4000-8000-000000000002', fullName: 'Test Admin', email: 'admin@example.invalid', role: ROLES.administrator, isEmailVerified: true }, accessTokenExpiresAt: Date.now()+60000, refreshTokenExpiresAt: Date.now()+120000 };
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: API_CONFIG, useValue: { baseUrl: 'https://localhost:7120/api' } },
      { provide: AuthService, useValue: { currentState: () => session } },
    ] });
    service = TestBed.inject(AdminProvidersService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('GETs exact list and filters', () => {
    const next = vi.fn();
    service.getProviders({ ...DEFAULT_PROVIDER_QUERY, search: ' Test ', status: 'PendingReview' }).subscribe(next);
    const req = http.expectOne(r => r.url === url);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('search')).toBe('Test');
    expect(req.request.params.get('status')).toBe('PendingReview');
    expect(req.request.params.get('sort')).toBe('newest');
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('pageSize')).toBe('20');
    req.flush(page); expect(next).toHaveBeenCalledWith(page);
  });
  it('rejects mismatched page', () => {
    const error = vi.fn(); service.getProviders(DEFAULT_PROVIDER_QUERY).subscribe({ error });
    http.expectOne(r => r.url === url).flush({ ...page, page: 2 }); expect(error).toHaveBeenCalledOnce();
  });
  it('GETs exact provider details', () => {
    const next = vi.fn(); service.getProviderById(provider.providerId).subscribe(next);
    const req = http.expectOne(url + '/' + provider.providerId); expect(req.request.method).toBe('GET'); req.flush(provider); expect(next).toHaveBeenCalledWith(provider);
  });
  it('rejects invalid route ID without HTTP', () => {
    const error = vi.fn(); service.getProviderById('../bad').subscribe({ error }); http.expectNone(() => true); expect(error).toHaveBeenCalledOnce();
  });
  it('rejects mismatched detail ID', () => {
    const error = vi.fn(); service.getProviderById(provider.providerId).subscribe({ error });
    http.expectOne(url + '/' + provider.providerId).flush({ ...provider, providerId: '00000000-0000-4000-8000-000000000003' }); expect(error).toHaveBeenCalledOnce();
  });
  it('blocks anonymous list, detail and review', () => {
    session = { status: 'anonymous' }; const error = vi.fn();
    service.getProviders(DEFAULT_PROVIDER_QUERY).subscribe({ error }); service.getProviderById(provider.providerId).subscribe({ error }); service.reviewProvider(provider, 'Rejected', 'Reviewed').subscribe({ error });
    http.expectNone(() => true); expect(error).toHaveBeenCalledTimes(3);
  });
  it('blocks provider actors', () => {
    if (session.status === 'authenticated') session = { ...session, user: { ...session.user, role: ROLES.provider } };
    const error = vi.fn(); service.reviewProvider(provider, 'Rejected', 'Reviewed').subscribe({ error }); http.expectNone(() => true); expect(error).toHaveBeenCalledOnce();
  });
  it.each(['Rejected', 'ChangesRequested', 'Approved'] as const)('POSTs exact %s contract', decision => {
    const next = vi.fn(); service.reviewProvider(provider, decision, 'Reviewed').subscribe(next);
    const req = http.expectOne(url + '/' + provider.providerId + '/review'); expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ decision, reason: 'Reviewed', expectedVersion: provider.version });
    const updated = { ...provider, status: decision, version: 'AAAAAAAAAAI=' }; req.flush(updated); expect(next).toHaveBeenCalledWith(updated);
  });
  it('blocks an unsupported decision before HTTP', () => {
    const error = vi.fn(); service.reviewProvider(provider, 'Suspended' as ProviderDecision, 'Reviewed').subscribe({ error }); http.expectNone(() => true); expect(error).toHaveBeenCalledOnce();
  });
  it('does not retry conflicts', () => {
    const error = vi.fn(); service.reviewProvider(provider, 'Rejected', 'Reviewed').subscribe({ error });
    const target = url + '/' + provider.providerId + '/review'; http.expectOne(target).flush(null, { status: 409, statusText: 'Conflict' }); http.expectNone(target); expect(error).toHaveBeenCalledOnce(); expect(error.mock.calls[0][0].status).toBe(409);
  });
  it('rejects unchanged version', () => {
    const error = vi.fn(); service.reviewProvider(provider, 'Rejected', 'Reviewed').subscribe({ error }); http.expectOne(url+'/'+provider.providerId+'/review').flush({ ...provider, status: 'Rejected' }); expect(error).toHaveBeenCalledOnce();
  });
  it('rejects unexpected decision', () => {
    const error = vi.fn(); service.reviewProvider(provider, 'Rejected', 'Reviewed').subscribe({ error }); http.expectOne(url+'/'+provider.providerId+'/review').flush({ ...provider, status: 'Approved', version: 'AAAAAAAAAAI=' }); expect(error).toHaveBeenCalledOnce();
  });
});