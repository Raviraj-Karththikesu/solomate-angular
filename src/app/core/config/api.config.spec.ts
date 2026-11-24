import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { API_CONFIG, buildApiUrl, trustedApiPath } from './api.config';
import { developmentEnvironment } from '../../../environments/environment.development';

const config = { baseUrl: developmentEnvironment.apiBaseUrl };

describe('SoloMate API destination', () => {
  it.each([
    [developmentEnvironment.applicationOrigin, config.baseUrl],
    ['https://deployment.example', null],
  ])('selects configuration for %s', (origin, expected) => {
    TestBed.configureTestingModule({
      providers: [{ provide: DOCUMENT, useValue: { location: { origin } } }],
    });
    expect(TestBed.inject(API_CONFIG).baseUrl).toBe(expected);
  });

  it('joins individual segments under the configured base', () => {
    expect(buildApiUrl({ baseUrl: config.baseUrl + '/' }, 'items', 'a-1')).toBe(
      config.baseUrl + '/items/a-1',
    );
    expect(trustedApiPath(config, config.baseUrl)).toBe('');
  });

  it.each(['..', '.', '', '/admin', 'a/b', 'https://other.example', '%2e%2e', 'x?y', 'a#b'])(
    'rejects unsafe path segment %j',
    (segment) => expect(() => buildApiUrl(config, segment)).toThrow(),
  );

  it.each([
    null,
    'http://localhost:7120/api',
    'https://host/',
    'https://user@host/api',
    'https://host/api?x=1',
  ])('fails closed for base %s', (baseUrl) => {
    expect(() => buildApiUrl({ baseUrl }, 'items')).toThrow();
    expect(trustedApiPath({ baseUrl }, config.baseUrl)).toBeNull();
  });
});
