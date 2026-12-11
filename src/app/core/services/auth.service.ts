import { HttpRequest } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import type { AuthResponseDto, AuthState, LoginRequest } from '../models/auth.models';
import { AUTH_TRANSPORT, type AuthResult } from './auth-transport';
import { readSession, type Session } from './auth-session';
import { normalizeHttpError } from './http-error';
import { API_CONFIG, trustedApiPath } from '../config/api.config';

const anonymous = Object.freeze({ status: 'anonymous' } as const);
const unavailable = { ok: false, reason: 'dependency-unavailable' } as const;
const noSession = { ok: false, reason: 'no-session' } as const;

/** Tab-scoped copy of the last sign-in, so a reload keeps the user signed in. */
const storageKey = 'solomate.session';

function tabStorage(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly #transport = inject(AUTH_TRANSPORT);
  readonly #api = inject(API_CONFIG);
  readonly #state = signal<AuthState>(anonymous);
  readonly state = this.#state.asReadonly();
  #session: Session | null = null;
  #version = 0;
  #timer?: ReturnType<typeof setTimeout>;
  #refreshing?: Promise<AuthResult<void>>;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clearSession());
  }

  currentState(): AuthState {
    this.#checkExpiry();
    return this.state();
  }

  authorizeApiRequest<T>(request: HttpRequest<T>): HttpRequest<T> {
    const path = trustedApiPath(this.#api, request.urlWithParams);
    if (path === null || ['auth/login', 'auth/refresh'].includes(path.toLowerCase()))
      return request;
    if (request.headers.has('Authorization')) return request.clone({ redirect: 'error' });
    this.#checkExpiry();
    return this.#session
      ? request.clone({
          setHeaders: { Authorization: 'Bearer ' + this.#session.accessToken },
          redirect: 'error',
        })
      : request;
  }

  clearSession(): void {
    this.#version++;
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#session = null;
    this.#refreshing = undefined;
    this.#state.set(anonymous);
    try {
      tabStorage()?.removeItem(storageKey);
    } catch {
      // Storage may be blocked; the in-memory session is already gone.
    }
  }

  /**
   * Restores the session saved by an earlier page load in this tab: reused while its
   * access token is valid, otherwise exchanged once through refresh. Anything unusable
   * is discarded and the user signs in again.
   */
  async restore(): Promise<void> {
    let dto: AuthResponseDto | null = null;
    try {
      const raw = tabStorage()?.getItem(storageKey);
      dto = raw ? (JSON.parse(raw) as AuthResponseDto) : null;
    } catch {
      dto = null;
    }
    if (!dto || this.#session) return;
    const version = this.#version;
    const now = Date.now();
    const saved = readSession(dto, now);
    if (saved) {
      this.#session = saved;
      this.#state.set(saved.profile);
      this.#scheduleExpiry();
      return;
    }
    const transport = this.#transport;
    const refreshToken = typeof dto.refreshToken === 'string' ? dto.refreshToken : '';
    const familyExpiry = Date.parse(String(dto.refreshTokenExpiresAt));
    if (!transport || !/^[A-Za-z0-9_-]{43}$/.test(refreshToken) || !(familyExpiry > now)) {
      this.clearSession();
      return;
    }
    const result = await this.#receive(version, () => transport.refresh({ refreshToken }));
    if (!result.ok && this.#version === version) this.clearSession();
  }

  async login(request: LoginRequest): Promise<AuthResult<void>> {
    this.clearSession();
    const transport = this.#transport;
    if (!transport) return unavailable;
    return this.#receive(this.#version, () => transport.login(request));
  }

  // Explicit refresh only. All callers in this session share one token exchange.
  refresh(): Promise<AuthResult<void>> {
    const transport = this.#transport;
    if (!transport) return Promise.resolve(unavailable);
    this.#checkExpiry();
    const session = this.#session;
    if (!session) return Promise.resolve(noSession);
    if (this.#refreshing) return this.#refreshing;
    const pending = this.#receive(
      this.#version,
      () => transport.refresh({ refreshToken: session.refreshToken }),
      session,
    );
    this.#refreshing = pending;
    void pending.finally(() => {
      if (this.#refreshing === pending) this.#refreshing = undefined;
    });
    return pending;
  }

  async logout(): Promise<AuthResult<void>> {
    this.#checkExpiry();
    const session = this.#session;
    this.clearSession();
    if (!this.#transport) return unavailable;
    if (!session) return noSession;
    try {
      return await this.#transport.logout(
        { refreshToken: session.refreshToken },
        session.accessToken,
      );
    } catch (error) {
      return { ok: false, reason: 'request-failed', error: normalizeHttpError(error) };
    }
  }

  async #receive(
    version: number,
    exchange: () => Promise<AuthResult<AuthResponseDto>>,
    previous?: Session,
  ): Promise<AuthResult<void>> {
    let result: AuthResult<AuthResponseDto>;
    try {
      result = await exchange();
    } catch (error) {
      result = { ok: false, reason: 'request-failed', error: normalizeHttpError(error) };
    }
    this.#checkExpiry();
    if (this.#version !== version) return { ok: false, reason: 'superseded' };
    if (!result.ok) {
      // Once a rotation has an uncertain outcome, the old refresh token cannot be reused safely.
      if (previous && !(result.reason === 'request-failed' && result.error.status === 403)) {
        this.clearSession();
      }
      return result;
    }
    const session = readSession(result.value, Date.now());
    if (
      !session ||
      (previous &&
        (previous.family !== session.family ||
          previous.profile.user.userId !== session.profile.user.userId ||
          previous.profile.user.role !== session.profile.user.role ||
          previous.profile.refreshTokenExpiresAt !== session.profile.refreshTokenExpiresAt ||
          previous.refreshToken === session.refreshToken))
    ) {
      this.clearSession();
      return { ok: false, reason: 'invalid-session' };
    }
    clearTimeout(this.#timer);
    this.#session = session;
    this.#state.set(session.profile);
    this.#scheduleExpiry();
    try {
      tabStorage()?.setItem(storageKey, JSON.stringify(result.value));
    } catch {
      // Without storage the session still works until the page is reloaded.
    }
    return { ok: true, value: undefined };
  }

  #checkExpiry(): void {
    const profile = this.#session?.profile;
    if (
      profile &&
      Math.min(profile.accessTokenExpiresAt, profile.refreshTokenExpiresAt) <= Date.now()
    ) {
      this.clearSession();
    }
  }

  #scheduleExpiry(): void {
    const profile = this.#session?.profile;
    if (!profile) return;
    const deadline = Math.min(profile.accessTokenExpiresAt, profile.refreshTokenExpiresAt);
    this.#timer = setTimeout(
      () => {
        this.#checkExpiry();
        this.#scheduleExpiry();
      },
      Math.min(Math.max(0, deadline - Date.now()), 2_147_483_647),
    );
  }
}
