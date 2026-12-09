import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree, type CanMatchFn, type Route } from '@angular/router';
import { API_CONFIG } from '../config/api.config';
import { authGuard, roleGuard } from '../guards/auth.guards';
import { jwtInterceptor } from '../interceptors/jwt.interceptor';
import { ROLES, WEB_ROLES, isWebRole, type AuthResponseDto } from '../models/auth.models';
import { AUTH_TRANSPORT, type AuthResult, type AuthTransport } from './auth-transport';
import { AuthService } from './auth.service';

const api = 'https://localhost:7120/api';
const credentials = { email: 'person@example.test', password: 'test-only' };
const instant = Date.UTC(2026, 0, 1);
const userId = '00000000-0000-4000-8000-000000000001';
const family = '00000000-0000-4000-8000-000000000002';

function dto(
  role: AuthResponseDto['role'] = ROLES.administrator,
  rotated = false,
): AuthResponseDto {
  const expires = instant + (rotated ? 905 : 900) * 1000;
  const payload = {
    sub: userId,
    role,
    sid: family,
    jti: rotated ? '00000000-0000-4000-8000-000000000004' : '00000000-0000-4000-8000-000000000003',
    exp: expires / 1000,
  };
  const encoded = btoa(JSON.stringify(payload))
    .replaceAll('=', '')
    .replaceAll('+', '-')
    .replaceAll('/', '_');
  return {
    userId,
    role,
    fullName: 'Test Person',
    email: credentials.email,
    isEmailVerified: true,
    tokenType: 'Bearer',
    accessToken: 'header.' + encoded + '.signature',
    refreshToken: (rotated ? 'b' : 'a').repeat(43),
    accessTokenExpiresAt: new Date(expires).toISOString(),
    refreshTokenExpiresAt: new Date(instant + 7 * 86400000).toISOString(),
  };
}

function setup(response = dto()) {
  const transport = {
    login: vi.fn<AuthTransport['login']>().mockResolvedValue({ ok: true, value: response }),
    refresh: vi
      .fn<AuthTransport['refresh']>()
      .mockResolvedValue({ ok: true, value: dto(response.role, true) }),
    logout: vi.fn<AuthTransport['logout']>().mockResolvedValue({ ok: true, value: undefined }),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: API_CONFIG, useValue: { baseUrl: api } },
      { provide: AUTH_TRANSPORT, useValue: transport },
      provideRouter([]),
      provideHttpClient(withInterceptors([jwtInterceptor])),
      provideHttpClientTesting(),
    ],
  });
  return { service: TestBed.inject(AuthService), transport };
}

function decide(guard: CanMatchFn, route: Route = {}) {
  const result = TestBed.runInInjectionContext(() => guard(route, []));
  return result instanceof UrlTree ? TestBed.inject(Router).serializeUrl(result) : result;
}

describe('common authentication foundation', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(instant);
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('exposes the exact web allowlist', () => {
    expect(WEB_ROLES).toEqual(['SYSTEM_ADMINISTRATOR', 'SERVICE_PROVIDER']);
    expect(WEB_ROLES.every(isWebRole)).toBe(true);
    expect([ROLES.traveler, 'Admin', 'service_provider', null].some(isWebRole)).toBe(false);
  });

  it('returns dependency-unavailable for all default operations without network activity', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([jwtInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    const service = TestBed.inject(AuthService);
    expect(service.state()).toEqual({ status: 'anonymous' });
    for (const result of [
      await service.login(credentials),
      await service.refresh(),
      await service.logout(),
    ]) {
      expect(result).toEqual({ ok: false, reason: 'dependency-unavailable' });
    }
    TestBed.inject(HttpTestingController).expectNone(() => true);
  });

  it.each([ROLES.traveler, 'ADMIN', '', undefined])('rejects disallowed role %s', async (role) => {
    const { service } = setup({ ...dto(), role: role as AuthResponseDto['role'] });
    expect(await service.login(credentials)).toEqual({ ok: false, reason: 'invalid-session' });
    expect(service.state().status).toBe('anonymous');
  });

  it.each([
    { userId: 'invalid' },
    { userId: family },
    { role: ROLES.provider },
    { isEmailVerified: false },
    { accessTokenExpiresAt: new Date(instant).toISOString() },
    { refreshTokenExpiresAt: 'invalid' },
    { accessToken: 'invalid' },
    { tokenType: 'Basic' },
  ])('rejects inconsistent identity or credentials %o', async (change) => {
    const { service } = setup({ ...dto(), ...change });
    expect((await service.login(credentials)).ok).toBe(false);
    expect(service.state().status).toBe('anonymous');
  });

  it('exposes only the profile and deadlines, and clears credentials locally', async () => {
    const { service, transport } = setup();
    expect((await service.login(credentials)).ok).toBe(true);
    const state = service.state();
    expect(state).toMatchObject({
      status: 'authenticated',
      user: { userId, role: ROLES.administrator },
    });
    expect(JSON.stringify(state)).not.toContain(dto().accessToken);
    expect(JSON.stringify(state)).not.toContain(dto().refreshToken);
    service.clearSession();
    expect(service.state().status).toBe('anonymous');
    expect(await service.refresh()).toEqual({ ok: false, reason: 'no-session' });
    expect(transport.logout).not.toHaveBeenCalled();
  });

  it('expires the public signal at the earlier of access and family expiry', async () => {
    const { service } = setup({
      ...dto(),
      refreshTokenExpiresAt: new Date(instant + 1000).toISOString(),
    });
    await service.login(credentials);
    vi.advanceTimersByTime(1000);
    expect(service.state().status).toBe('anonymous');
  });

  it('shares one refresh, rotates both tokens, and uses the replacement for logout', async () => {
    const { service, transport } = setup();
    await service.login(credentials);
    const first = service.refresh();
    expect(service.refresh()).toBe(first);
    expect((await first).ok).toBe(true);
    expect(transport.refresh).toHaveBeenCalledTimes(1);
    expect(transport.refresh).toHaveBeenCalledWith({ refreshToken: dto().refreshToken });
    const next = dto(ROLES.administrator, true);
    expect(service.state()).toMatchObject({
      accessTokenExpiresAt: Date.parse(next.accessTokenExpiresAt),
    });
    await service.logout();
    expect(transport.logout).toHaveBeenCalledWith(
      { refreshToken: next.refreshToken },
      next.accessToken,
    );
    expect(service.state().status).toBe('anonymous');
  });

  it('discards a completed token rotation after local sign-out', async () => {
    const { service, transport } = setup();
    await service.login(credentials);
    let finish!: (value: AuthResult<AuthResponseDto>) => void;
    transport.refresh.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const pending = service.refresh();
    service.clearSession();
    finish({ ok: true, value: dto(ROLES.administrator, true) });
    expect(await pending).toEqual({ ok: false, reason: 'superseded' });
    expect(service.state().status).toBe('anonymous');
  });

  it('reports failed server logout after clearing local state', async () => {
    const { service, transport } = setup();
    await service.login(credentials);
    transport.logout.mockRejectedValueOnce(new HttpErrorResponse({ status: 503 }));
    expect(await service.logout()).toMatchObject({
      ok: false,
      reason: 'request-failed',
      error: { status: 503 },
    });
    expect(service.state().status).toBe('anonymous');
  });

  it.each([
    [api + '/items?limit=10', true],
    [api + '/auth/logout', true],
    ['https://third.example/api/items', false],
    ['https://localhost.example:7120/api/items', false],
    ['https://localhost:7120@other.example/api/items', false],
    ['https://localhost:7121/api/items', false],
    ['http://localhost:7120/api/items', false],
    [api + '-other/items', false],
    [api + '/../outside', false],
    [api + '/%2e%2e/outside', false],
    [api + '/auth%2flogin', false],
    ['/api/items', false],
    [api + '/auth/login', false],
    [api + '/auth/Refresh/?x=1', false],
  ])('scopes bearer on %s', async (url, attach) => {
    const { service } = setup();
    await service.login(credentials);
    TestBed.inject(HttpClient).post(url, {}).subscribe();
    const http = TestBed.inject(HttpTestingController);
    const req = http.expectOne(url);
    expect(req.request.headers.get('Authorization')).toBe(
      attach ? 'Bearer ' + dto().accessToken : null,
    );
    if (attach) expect(req.request.redirect).toBe('error');
    req.flush({});
    http.verify();
  });

  it('preserves a valid session on forbidden responses without retry or refresh', async () => {
    const { service, transport } = setup();
    await service.login(credentials);
    TestBed.inject(HttpClient)
      .post(api + '/items', {})
      .subscribe({ error: () => {} });
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(api + '/items').flush(null, { status: 403, statusText: 'Forbidden' });
    http.verify();
    expect(transport.refresh).not.toHaveBeenCalled();
    expect(service.state().status).toBe('authenticated');
  });

  it('fails closed for anonymous or expired sessions even before a delayed timer runs', async () => {
    const { service } = setup();
    const route = { data: { roles: [ROLES.administrator] } };
    expect(decide(authGuard)).toBe('/');
    expect(decide(roleGuard, route)).toBe('/');
    await service.login(credentials);
    expect(decide(authGuard)).toBe(true);
    vi.setSystemTime(instant + 900000);
    expect(decide(roleGuard, route)).toBe('/');
    expect(decide(authGuard)).toBe('/');
    TestBed.inject(HttpClient)
      .get(api + '/items')
      .subscribe();
    const req = TestBed.inject(HttpTestingController).expectOne(api + '/items');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it.each(WEB_ROLES)(
    'admits only matching, fully recognized role metadata for %s',
    async (role) => {
      const { service } = setup(dto(role));
      await service.login(credentials);
      expect(decide(roleGuard, { data: { roles: [role] } })).toBe(true);
      for (const roles of [
        undefined,
        [],
        role,
        ['UNKNOWN'],
        [role, 'UNKNOWN'],
        [ROLES.traveler],
        WEB_ROLES.filter((other) => other !== role),
      ]) {
        expect(decide(roleGuard, { data: { roles } })).toBe('/');
      }
    },
  );

  it('uses reserved redirect destinations once those routes are configured', async () => {
    const { service } = setup();
    TestBed.inject(Router).resetConfig([
      { path: 'login', children: [] },
      { path: 'access-denied', children: [] },
    ]);
    expect(decide(authGuard)).toBe('/login');
    await service.login(credentials);
    expect(decide(roleGuard, {})).toBe('/access-denied');
  });
});

describe('session kept across a reload of the same tab', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(instant);
    sessionStorage.clear();
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    sessionStorage.clear();
  });

  it('saves the sign-in and a new page load reuses it without a request', async () => {
    const first = setup(dto(ROLES.provider));
    await first.service.login(credentials);
    expect(sessionStorage.getItem('solomate.session')).toContain(userId);

    const saved = sessionStorage.getItem('solomate.session');
    TestBed.resetTestingModule();
    sessionStorage.setItem('solomate.session', saved!);

    const reloaded = setup();
    await reloaded.service.restore();
    const state = reloaded.service.currentState();
    expect(state.status === 'authenticated' && state.user.role).toBe(ROLES.provider);
    expect(reloaded.transport.refresh).not.toHaveBeenCalled();
  });

  it('refreshes once when the saved access token has expired', async () => {
    sessionStorage.setItem('solomate.session', JSON.stringify(dto(ROLES.provider)));
    vi.setSystemTime(instant + 901 * 1000);
    const { service, transport } = setup(dto(ROLES.provider));
    transport.refresh.mockResolvedValue({ ok: true, value: dto(ROLES.provider, true) });
    // The rotated token from the mock is only valid until +905 s.
    await service.restore();
    expect(transport.refresh).toHaveBeenCalledWith({ refreshToken: 'a'.repeat(43) });
    expect(service.currentState().status).toBe('authenticated');
  });

  it('drops a saved session the server no longer accepts', async () => {
    sessionStorage.setItem('solomate.session', JSON.stringify(dto(ROLES.provider)));
    vi.setSystemTime(instant + 901 * 1000);
    const { service, transport } = setup();
    transport.refresh.mockResolvedValue({ ok: false, reason: 'unauthorized' } as never);
    await service.restore();
    expect(service.currentState().status).toBe('anonymous');
    expect(sessionStorage.getItem('solomate.session')).toBeNull();
  });

  it('ignores damaged saved data and signing out removes it', async () => {
    sessionStorage.setItem('solomate.session', '{not json');
    const broken = setup();
    await broken.service.restore();
    expect(broken.service.currentState().status).toBe('anonymous');
    expect(broken.transport.refresh).not.toHaveBeenCalled();

    await broken.service.login(credentials);
    expect(sessionStorage.getItem('solomate.session')).not.toBeNull();
    await broken.service.logout();
    expect(sessionStorage.getItem('solomate.session')).toBeNull();
  });
});
