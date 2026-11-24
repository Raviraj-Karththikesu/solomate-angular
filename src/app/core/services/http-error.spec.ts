import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { normalizeHttpError } from './http-error';

describe('HTTP error normalization', () => {
  it.each([0, 400, 401, 403, 404, 409, 429, 500, 503])(
    'handles an empty status %i response',
    (status) => {
      const error = normalizeHttpError(new HttpErrorResponse({ status }));
      expect(error.status).toBe(status);
      expect(error.title).toBeTruthy();
      expect(error.detail).toBeUndefined();
    },
  );

  it('reads public Problem Details fields and keeps the actual HTTP status', () => {
    const error = normalizeHttpError(
      new HttpErrorResponse({
        status: 429,
        error: {
          status: 500,
          title: 'Too many requests',
          detail: 'Too many requests. Please try again later.',
          code: 'RateLimitExceeded',
          traceId: 'abc-123',
          retryAfterSeconds: 15,
        },
      }),
    );
    expect(error).toMatchObject({
      status: 429,
      title: 'Too many requests',
      detail: 'Too many requests. Please try again later.',
      code: 'RateLimitExceeded',
      traceId: 'abc-123',
      retryAfterSeconds: 15,
    });
  });

  it('preserves affected fields without reflecting unreviewed exception text', () => {
    const error = normalizeHttpError(
      new HttpErrorResponse({
        status: 400,
        error: {
          title: 'internal exception',
          detail: 'internal exception',
          errors: { Email: ['internal exception'] },
        },
      }),
    );
    expect(error.validationErrors).toEqual({ Email: 'Check this field.' });
    expect(JSON.stringify(error)).not.toContain('internal exception');
  });

  it('uses a numeric retry header when the body delay is invalid', () => {
    expect(
      normalizeHttpError(
        new HttpErrorResponse({
          status: 429,
          headers: new HttpHeaders({ 'Retry-After': '3' }),
          error: { retryAfterSeconds: -1 },
        }),
      ).retryAfterSeconds,
    ).toBe(3);
  });

  it.each(['<html>internal exception</html>', [], 100])(
    'ignores unexpected HTTP bodies',
    (body) => {
      expect(normalizeHttpError(new HttpErrorResponse({ status: 500, error: body })).title).toBe(
        'The service could not complete the request.',
      );
    },
  );

  it('redacts unexpected thrown errors', () => {
    expect(normalizeHttpError(new Error('internal exception'))).toMatchObject({
      status: null,
      title: 'The request could not be completed.',
    });
  });
});
