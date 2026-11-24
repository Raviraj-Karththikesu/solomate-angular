export const ROLES = {
  administrator: 'SYSTEM_ADMINISTRATOR',
  provider: 'SERVICE_PROVIDER',
  traveler: 'TRAVELER',
} as const;

export type CanonicalRole = (typeof ROLES)[keyof typeof ROLES];
export const WEB_ROLES = Object.freeze([ROLES.administrator, ROLES.provider] as const);
export type WebRole = (typeof WEB_ROLES)[number];
export function isWebRole(value: unknown): value is WebRole {
  return WEB_ROLES.some((role) => role === value);
}

export interface LoginRequest {
  readonly email: string;
  readonly password: string;
}
export interface RefreshRequest {
  readonly refreshToken: string;
}
export type LogoutRequest = RefreshRequest;

// Audited service DTO members at b62e45b. The HTTP envelope is still unconfirmed.
export interface AuthResponseDto {
  readonly userId: string;
  readonly fullName: string;
  readonly email: string;
  readonly role: CanonicalRole;
  readonly isEmailVerified: boolean;
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly tokenType: string;
  readonly accessTokenExpiresAt: string;
  readonly refreshTokenExpiresAt: string;
}

export interface WebUser {
  readonly userId: string;
  readonly fullName: string;
  readonly email: string;
  readonly role: WebRole;
  readonly isEmailVerified: true;
}

export type AuthState =
  | { readonly status: 'anonymous' }
  | {
      readonly status: 'authenticated';
      readonly user: WebUser;
      readonly accessTokenExpiresAt: number;
      readonly refreshTokenExpiresAt: number;
    };
