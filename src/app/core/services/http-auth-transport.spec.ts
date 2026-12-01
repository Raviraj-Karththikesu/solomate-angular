import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_CONFIG } from '../config/api.config';
import { HttpAuthTransport } from './http-auth-transport';

const api = 'https://localhost:7120/api';

function setup(baseUrl: string | null = api) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: API_CONFIG, useValue: { baseUrl } },
    ],
  });
  return {
    transport: TestBed.inject(HttpAuthTransport),
    http: TestBed.inject(HttpTestingController),
  };
}

describe('HttpAuthTransport', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('posts credentials to /auth/login and returns the body', async () => {
    const { transport, http } = setup();
    const pending = transport.login({ email: 'a@example.test', password: 'pw' });
    const request = http.expectOne(`${api}/auth/login`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email: 'a@example.test', password: 'pw' });
    request.flush({ userId: 'x' });
    await expect(pending).resolves.toEqual({ ok: true, value: { userId: 'x' } });
  });

  it('maps 401 to request-failed with the normalized status', async () => {
    const { transport, http } = setup();
    const pending = transport.login({ email: 'a@example.test', password: 'bad' });
    http
      .expectOne(`${api}/auth/login`)
      .flush({ title: 'Authentication failed' }, { status: 401, statusText: 'Unauthorized' });
    const result = await pending;
    expect(result.ok).toBe(false);
    expect(!result.ok && result.reason).toBe('request-failed');
    expect(!result.ok && result.reason === 'request-failed' && result.error.status).toBe(401);
  });

  it('maps 503 to dependency-unavailable', async () => {
    const { transport, http } = setup();
    const pending = transport.refresh({ refreshToken: 'a'.repeat(43) });
    http
      .expectOne(`${api}/auth/refresh`)
      .flush(null, { status: 503, statusText: 'Service Unavailable' });
    await expect(pending).resolves.toEqual({ ok: false, reason: 'dependency-unavailable' });
  });

  it('sends the captured bearer on logout and resolves void on 204', async () => {
    const { transport, http } = setup();
    const pending = transport.logout({ refreshToken: 'r'.repeat(43) }, 'h.p.s');
    const request = http.expectOne(`${api}/auth/logout`);
    expect(request.request.headers.get('Authorization')).toBe('Bearer h.p.s');
    expect(request.request.body).toEqual({ refreshToken: 'r'.repeat(43) });
    request.flush(null, { status: 204, statusText: 'No Content' });
    await expect(pending).resolves.toEqual({ ok: true, value: undefined });
  });

  it('reports dependency-unavailable without a configured API', async () => {
    const { transport } = setup(null);
    await expect(transport.login({ email: 'a@example.test', password: 'pw' })).resolves.toEqual({
      ok: false,
      reason: 'dependency-unavailable',
    });
  });
});
