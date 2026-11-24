import { DOCUMENT, inject, InjectionToken } from '@angular/core';
import { developmentEnvironment } from '../../../environments/environment.development';

export interface ApiConfig {
  readonly baseUrl: string | null;
}

// Deployments supply their own API_CONFIG provider at bootstrap.
export const API_CONFIG = new InjectionToken<ApiConfig>('SoloMate API configuration', {
  providedIn: 'root',
  factory: () => ({
    baseUrl:
      inject(DOCUMENT).location?.origin === developmentEnvironment.applicationOrigin
        ? developmentEnvironment.apiBaseUrl
        : null,
  }),
});

const segment = /^[A-Za-z0-9_~-][A-Za-z0-9._~-]*$/;
const absoluteHttps = /^https:\/\/([^/?#]+)(\/[^?#]*)?(?:\?[^#]*)?$/i;

function parseApiUrl(input: string): URL | null {
  // Inspect the original path before URL can normalize traversal or backslashes.
  const match = absoluteHttps.exec(input);
  if (!match || /[\s\\\u0000-\u001f\u007f]/u.test(input) || /[@%]/.test(match[1])) return null;
  const path = (match[2] ?? '/').replace(/\/$/, '');
  if (
    path &&
    !path
      .slice(1)
      .split('/')
      .every((part) => segment.test(part))
  )
    return null;
  try {
    return new URL(input);
  } catch {
    return null;
  }
}

function apiBase(config: ApiConfig): URL | null {
  if (!config.baseUrl || config.baseUrl.includes('?')) return null;
  const base = parseApiUrl(config.baseUrl);
  return base && base.pathname !== '/' ? base : null;
}

// Paths use explicit segments (including GUIDs). Pass query values via HttpParams.
export function buildApiUrl(config: ApiConfig, ...segments: string[]): string {
  const base = apiBase(config);
  if (!base || !segments.every((part) => segment.test(part))) {
    throw new Error('Invalid API configuration or path segment.');
  }
  return [base.href.replace(/\/$/, ''), ...segments].join('/');
}

// A null result means the request is outside the configured credential boundary.
export function trustedApiPath(config: ApiConfig, requestUrl: string): string | null {
  const base = apiBase(config);
  const target = parseApiUrl(requestUrl);
  if (!base || !target || target.origin !== base.origin) return null;
  const prefix = base.pathname.replace(/\/$/, '');
  const path = target.pathname.replace(/\/$/, '');
  if (path === prefix) return '';
  return path.startsWith(prefix + '/') ? path.slice(prefix.length + 1) : null;
}
