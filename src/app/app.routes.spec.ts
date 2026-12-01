import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { routes } from './app.routes';
import {
  ROLES,
  type AuthState,
  type WebRole,
} from './core/models/auth.models';
import { AuthService } from './core/services/auth.service';

describe('SoloMate root routing', () => {
  let session: AuthState;

  function authenticate(role: WebRole): void {
    session = {
      status: 'authenticated',
      user: {
        userId: '00000000-0000-4000-8000-000000000001',
        fullName: 'Test Account',
        email: 'test@example.invalid',
        role,
        isEmailVerified: true,
      },
      accessTokenExpiresAt: Date.now() + 60000,
      refreshTokenExpiresAt: Date.now() + 120000,
    };
  }

  beforeEach(() => {
    session = { status: 'anonymous' };

    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        {
          provide: AuthService,
          useValue: {
            currentState: () => session,
          },
        },
      ],
    });
  });

  async function navigate(path: string) {
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl(path);

    return {
      url: TestBed.inject(Router).url,
      text: harness.routeNativeElement?.textContent ?? '',
    };
  }

  it('redirects root URL to login', async () => {
    const result = await navigate('/');
    expect(result.url).toBe('/login');
  });

  it('renders authentication availability notice', async () => {
    const result = await navigate('/login');
    expect(result.text).toContain('Sign-in is currently unavailable');
  });

  it('redirects anonymous admin access to login', async () => {
    const result = await navigate('/admin');
    expect(result.url).toBe('/login');
  });

  it('redirects anonymous provider access to login', async () => {
    const result = await navigate('/service-provider');
    expect(result.url).toBe('/login');
  });

  it('allows administrator to match admin route', async () => {
    authenticate(ROLES.administrator);

    const result = await navigate('/admin');

    expect(result.url).toBe('/admin');
    expect(result.text).toContain('Admin Dashboard');
    expect(result.text).toContain('System administration overview');
    expect(result.text).toContain('User Management');
  });

  it('allows provider to match provider route', async () => {
    authenticate(ROLES.provider);

    const result = await navigate('/service-provider');

    expect(result.url).toBe('/service-provider');
    expect(result.text).toContain('Service Provider workspace');
  });

  it('rejects provider access to administration', async () => {
    authenticate(ROLES.provider);

    const result = await navigate('/admin');

    expect(result.url).toBe('/access-denied');
  });

  it('rejects administrator access to provider routes', async () => {
    authenticate(ROLES.administrator);

    const result = await navigate('/service-provider');

    expect(result.url).toBe('/access-denied');
  });

  it('rejects unsupported Traveler role', async () => {
    authenticate(ROLES.traveler as WebRole);

    const result = await navigate('/admin');

    expect(result.url).toBe('/access-denied');
  });

  it('renders access denied without redirect loops', async () => {
    const result = await navigate('/access-denied');

    expect(result.url).toBe('/access-denied');
    expect(result.text).toContain('Access denied');
  });

  it('renders not-found feedback for unknown URLs', async () => {
    const result = await navigate('/unknown-route');

    expect(result.text).toContain('Page not found');
  });

  it('protects nested admin routes from anonymous access', async () => {
    const result = await navigate('/admin/users');

    expect(result.url).toBe('/login');
  });
});