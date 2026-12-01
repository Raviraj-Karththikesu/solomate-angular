import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_CONFIG, buildApiUrl } from '../config/api.config';
import type {
  AuthResponseDto,
  LoginRequest,
  LogoutRequest,
  RefreshRequest,
} from '../models/auth.models';
import type { AuthResult, AuthTransport } from './auth-transport';
import { normalizeHttpError } from './http-error';

// HTTPS adapter for the backend contract at /api/auth (login 200, refresh 200, logout 204).
// The response body is returned as-is; AuthService validates it with readSession.
@Injectable({ providedIn: 'root' })
export class HttpAuthTransport implements AuthTransport {
  readonly #http = inject(HttpClient);
  readonly #api = inject(API_CONFIG);

  login(request: LoginRequest): Promise<AuthResult<AuthResponseDto>> {
    return this.#post<AuthResponseDto>('login', {
      email: request.email,
      password: request.password,
    });
  }

  refresh(request: RefreshRequest): Promise<AuthResult<AuthResponseDto>> {
    return this.#post<AuthResponseDto>('refresh', { refreshToken: request.refreshToken });
  }

  async logout(request: LogoutRequest, accessToken: string): Promise<AuthResult<void>> {
    const result = await this.#post<unknown>(
      'logout',
      { refreshToken: request.refreshToken },
      new HttpHeaders({ Authorization: 'Bearer ' + accessToken }),
    );
    return result.ok ? { ok: true, value: undefined } : result;
  }

  async #post<T>(
    operation: 'login' | 'refresh' | 'logout',
    body: object,
    headers?: HttpHeaders,
  ): Promise<AuthResult<T>> {
    let url: string;
    try {
      url = buildApiUrl(this.#api, 'auth', operation);
    } catch {
      return { ok: false, reason: 'dependency-unavailable' };
    }
    try {
      const value = await firstValueFrom(this.#http.post<T>(url, body, { headers }));
      return { ok: true, value };
    } catch (error) {
      const normalized = normalizeHttpError(error);
      return normalized.status === 503
        ? { ok: false, reason: 'dependency-unavailable' }
        : { ok: false, reason: 'request-failed', error: normalized };
    }
  }
}
