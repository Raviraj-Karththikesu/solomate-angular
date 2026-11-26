import { Injectable, inject } from '@angular/core';

import {
  HttpClient,
  HttpParams
} from '@angular/common/http';

import {
  Observable,
  defer,
  map,
  catchError,
  throwError
} from 'rxjs';

import {
  API_CONFIG,
  buildApiUrl
} from '../../../core/config/api.config';

import {
  normalizeHttpError
} from '../../../core/services/http-error';

import type {
  ProviderApiResponse
} from '../models/provider-api-response.model';

@Injectable({ providedIn: 'root' })
export class ProviderApiService {

  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);

  patch<T>(
    segments: readonly string[],
    body: object
  ): Observable<T> {

    return defer(() => {

      const url = buildApiUrl(
        this.config,
        'v1',
        ...segments
      );

      return this.http.patch<ProviderApiResponse<T>>(
        url,
        body
      );

    }).pipe(

      map(response => {

        if (
          !response ||
          response.success !== true ||
          response.data === null ||
          response.data === undefined
        ) {
          throw new Error('Invalid provider response.');
        }

        return response.data;

      }),

      catchError(error =>
        throwError(() => normalizeHttpError(error))
      )

    );

  }

  post<T>(
    segments: readonly string[],
    body: object
  ): Observable<T> {

    return defer(() => {

      const url = buildApiUrl(
        this.config,
        'v1',
        ...segments
      );

      return this.http.post<ProviderApiResponse<T>>(
        url,
        body
      );

    }).pipe(

      map(response => {

        if (
          !response ||
          response.success !== true ||
          response.data === null ||
          response.data === undefined
        ) {
          throw new Error('Invalid provider response.');
        }

        return response.data;

      }),

      catchError(error =>
        throwError(() => normalizeHttpError(error))
      )

    );

  }

  get<T>(
    segments: readonly string[],
    params?: HttpParams
  ): Observable<T> {

    return defer(() => {

      const url = buildApiUrl(
        this.config,
        'v1',
        ...segments
      );

      return this.http.get<ProviderApiResponse<T>>(
        url,
        { params }
      );

    }).pipe(

      map(response => {

        if (
          !response ||
          response.success !== true ||
          response.data === null ||
          response.data === undefined
        ) {
          throw new Error('Invalid provider response.');
        }

        return response.data;

      }),

      catchError(error =>
        throwError(() => normalizeHttpError(error))
      )

    );
  }
}
