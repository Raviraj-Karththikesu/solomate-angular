import { HttpErrorResponse } from '@angular/common/http';

const messages: Readonly<Record<number, string>> = {
  0: 'Unable to reach the service.',
  400: 'Check the information you entered.',
  401: 'Authentication is required.',
  403: 'You do not have access to this operation.',
  404: 'The requested resource could not be found.',
  409: 'The resource has changed. Review its current state.',
  429: 'Too many requests. Please try again later.',
  500: 'The service could not complete the request.',
  503: 'The service is temporarily unavailable.',
};

// Only reviewed public text can flow from the backend into user-facing messages.
const publicText = new Set([
  'Invalid authentication request',
  'Authentication failed',
  'Access denied',
  'Too many requests',
  'Request conflict',
  'Authentication unavailable',
  'Invalid email or password.',
  'Email verification is required.',
  'The supplied token is invalid or expired.',
  'Access denied.',
  'The supplied information is invalid.',
  'The supplied request is invalid.',
  'Too many requests. Please try again later.',
  'This operation is temporarily unavailable.',
]);

export interface CommonHttpError {
  readonly status: number | null;
  readonly title: string;
  readonly detail?: string;
  readonly code?: string;
  readonly traceId?: string;
  readonly validationErrors?: Readonly<Record<string, string>>;
  readonly retryAfterSeconds?: number;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function publicMessage(value: unknown): string | undefined {
  return typeof value === 'string' && publicText.has(value) ? value : undefined;
}

function identifier(value: unknown): string | undefined {
  return typeof value === 'string' && /^[a-zA-Z0-9_:-]{1,128}$/.test(value) ? value : undefined;
}

function retryDelay(value: unknown): number | undefined {
  const seconds = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  return typeof seconds === 'number' && Number.isSafeInteger(seconds) && seconds >= 0
    ? seconds
    : undefined;
}

function fieldErrors(value: unknown): Record<string, string> | undefined {
  if (!record(value)) return undefined;
  const errors: Record<string, string> = Object.create(null);
  for (const [name, messages] of Object.entries(value)) {
    if (/^[A-Za-z][\w.]{0,63}$/.test(name) && Array.isArray(messages) && messages.length) {
      errors[name] = 'Check this field.';
    }
  }
  return Object.keys(errors).length ? errors : undefined;
}

export function normalizeHttpError(error: unknown): CommonHttpError {
  const http = error instanceof HttpErrorResponse ? error : null;
  const body = record(http?.error) ? (http.error as Record<string, unknown>) : {};
  // The transport status takes precedence over a conflicting Problem Details status.
  const status = http?.status ?? null;
  return {
    status,
    title:
      publicMessage(body['title']) ??
      messages[status ?? -1] ??
      'The request could not be completed.',
    detail: publicMessage(body['detail']),
    code: identifier(body['code']),
    traceId: identifier(body['traceId']),
    validationErrors: fieldErrors(body['errors']),
    retryAfterSeconds:
      retryDelay(body['retryAfterSeconds']) ?? retryDelay(http?.headers.get('Retry-After')),
  };
}
