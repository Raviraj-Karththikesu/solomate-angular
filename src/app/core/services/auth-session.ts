import { isWebRole, type AuthResponseDto, type AuthState } from '../models/auth.models';

export interface Session {
  readonly profile: Extract<AuthState, { status: 'authenticated' }>;
  readonly family: string;
  readonly accessToken: string;
  readonly refreshToken: string;
}

function guid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value) &&
    value !== '00000000-0000-0000-0000-000000000000'
  );
}

function utcTime(value: unknown): number {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
  )
    return NaN;
  return Date.parse(value);
}

// Consistency check on data received from the trusted transport. Signature validation
// and authorization remain the API's responsibility.
export function readSession(dto: AuthResponseDto, now: number): Session | null {
  if (
    !dto ||
    !guid(dto.userId) ||
    !isWebRole(dto.role) ||
    dto.isEmailVerified !== true ||
    typeof dto.email !== 'string' ||
    !/^[^\s@]+@[^\s@]+$/.test(dto.email) ||
    typeof dto.fullName !== 'string' ||
    !dto.fullName.trim() ||
    dto.tokenType !== 'Bearer' ||
    typeof dto.refreshToken !== 'string' ||
    !/^[A-Za-z0-9_-]{43}$/.test(dto.refreshToken) ||
    typeof dto.accessToken !== 'string' ||
    dto.accessToken.length > 16384 ||
    !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(dto.accessToken)
  )
    return null;

  const accessExpiry = utcTime(dto.accessTokenExpiresAt);
  const familyExpiry = utcTime(dto.refreshTokenExpiresAt);
  if (!(accessExpiry > now && familyExpiry > now)) return null;
  try {
    const payload = dto.accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(payload));
    if (
      !claims ||
      !guid(claims.sub) ||
      claims.sub.toLowerCase() !== dto.userId.toLowerCase() ||
      claims.role !== dto.role ||
      !guid(claims.jti) ||
      !guid(claims.sid) ||
      !Number.isSafeInteger(claims.exp) ||
      claims.exp * 1000 !== accessExpiry
    )
      return null;

    const user = Object.freeze({
      userId: dto.userId.toLowerCase(),
      fullName: dto.fullName,
      email: dto.email,
      role: dto.role,
      isEmailVerified: true as const,
    });
    return {
      profile: Object.freeze({
        status: 'authenticated',
        user,
        accessTokenExpiresAt: accessExpiry,
        refreshTokenExpiresAt: familyExpiry,
      }),
      accessToken: dto.accessToken,
      refreshToken: dto.refreshToken,
      family: claims.sid.toLowerCase(),
    };
  } catch {
    return null;
  }
}
