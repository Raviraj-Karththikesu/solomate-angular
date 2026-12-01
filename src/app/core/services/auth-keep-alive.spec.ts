import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { AuthState } from '../models/auth.models';
import { AuthKeepAlive, REFRESH_LEAD_MS } from './auth-keep-alive';
import { AuthService } from './auth.service';

describe('AuthKeepAlive', () => {
  const now = Date.UTC(2026, 0, 1);
  let state: ReturnType<typeof signal<AuthState>>;
  let refresh: ReturnType<typeof vi.fn>;

  function authenticated(accessMs: number): AuthState {
    return {
      status: 'authenticated',
      user: {
        userId: '00000000-0000-4000-8000-000000000001',
        fullName: 'Test Admin',
        email: 'admin@example.test',
        role: 'SYSTEM_ADMINISTRATOR',
        isEmailVerified: true,
      },
      accessTokenExpiresAt: now + accessMs,
      refreshTokenExpiresAt: now + 7 * 86_400_000,
    };
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    state = signal<AuthState>({ status: 'anonymous' });
    refresh = vi.fn().mockResolvedValue({ ok: true, value: undefined });
    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: { state, refresh } }],
    });
  });

  afterEach(() => vi.useRealTimers());

  it('refreshes one minute before the access token expires', () => {
    TestBed.inject(AuthKeepAlive);
    state.set(authenticated(15 * 60_000));
    TestBed.tick();

    vi.advanceTimersByTime(15 * 60_000 - REFRESH_LEAD_MS - 1);
    expect(refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('cancels the pending refresh after sign-out', () => {
    TestBed.inject(AuthKeepAlive);
    state.set(authenticated(15 * 60_000));
    TestBed.tick();
    state.set({ status: 'anonymous' });
    TestBed.tick();

    vi.advanceTimersByTime(20 * 60_000);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('reschedules after a rotated session arrives', () => {
    TestBed.inject(AuthKeepAlive);
    state.set(authenticated(15 * 60_000));
    TestBed.tick();
    vi.advanceTimersByTime(14 * 60_000);
    expect(refresh).toHaveBeenCalledTimes(1);

    state.set(authenticated(29 * 60_000));
    TestBed.tick();
    vi.advanceTimersByTime(14 * 60_000);
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});
