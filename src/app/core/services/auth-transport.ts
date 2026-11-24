import { InjectionToken } from '@angular/core';
import type {
  AuthResponseDto,
  LoginRequest,
  LogoutRequest,
  RefreshRequest,
} from '../models/auth.models';
import type { CommonHttpError } from './http-error';

export type AuthFailure =
  | {
      readonly ok: false;
      readonly reason: 'dependency-unavailable' | 'no-session' | 'invalid-session' | 'superseded';
    }
  | { readonly ok: false; readonly reason: 'request-failed'; readonly error: CommonHttpError };
export type AuthResult<T> = { readonly ok: true; readonly value: T } | AuthFailure;

// A future adapter owns wire-envelope validation, status mapping and HTTPS delivery.
// Logout receives the captured bearer so local cleanup does not race HTTP dispatch.
export interface AuthTransport {
  login(request: LoginRequest): Promise<AuthResult<AuthResponseDto>>;
  refresh(request: RefreshRequest): Promise<AuthResult<AuthResponseDto>>;
  logout(request: LogoutRequest, accessToken: string): Promise<AuthResult<void>>;
}

// Deliberately unbound until the backend publishes the HTTP contract.
export const AUTH_TRANSPORT = new InjectionToken<AuthTransport | null>(
  'SoloMate authentication transport',
  {
    providedIn: 'root',
    factory: () => null,
  },
);
