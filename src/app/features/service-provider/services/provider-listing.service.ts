import {
  validateUpdateListing,
  buildUpdateListingBody
} from './listing-update.validation';

import type {
  UpdateProviderListingRequest
} from '../models/provider-listing.model';

import {
  validateCreateListing,
  buildCreateListingBody
} from './listing-create.validation';

import type {
  CreateProviderListingRequest
} from '../models/provider-listing.model';

import { Injectable, inject } from '@angular/core';
import { HttpParams } from '@angular/common/http';
import { throwError, Observable } from 'rxjs';

import { ProviderApiService } from './provider-api.service';

import {
  normalizeHttpError
} from '../../../core/services/http-error';

import type {
  ProviderListing,
  ProviderListingPage
} from '../models/provider-listing.model';

@Injectable({ providedIn: 'root' })
export class ProviderListingService {

  private readonly api = inject(ProviderApiService);

  updateDraft(
    listingId: string,
    request: UpdateProviderListingRequest
  ): Observable<ProviderListing> {

    const errors = validateUpdateListing(
      listingId,
      request
    );

    if (errors.length > 0) {

      return throwError(() =>
        normalizeHttpError(
          new Error('Invalid listing update request.')
        )
      );

    }

    return this.api.patch<ProviderListing>(
      ['provider', 'listings', listingId],
      buildUpdateListingBody(request)
    );

  }

  createDraft(
    request: CreateProviderListingRequest
  ): Observable<ProviderListing> {

    const errors = validateCreateListing(request);

    if (errors.length > 0) {

      return throwError(() =>
        normalizeHttpError(
          new Error('Invalid listing creation request.')
        )
      );

    }

    const body = buildCreateListingBody(request);

    return this.api.post<ProviderListing>(
      ['provider', 'listings'],
      body
    );

  }

  getOwnListings(
    page = 1,
    pageSize = 20
  ): Observable<ProviderListingPage> {

    if (
      !Number.isSafeInteger(page) ||
      !Number.isSafeInteger(pageSize) ||
      page < 1 ||
      page > 2147483647 ||
      pageSize < 1 ||
      pageSize > 100 ||
      (page - 1) * pageSize > 2147483647
    ) {
      return throwError(() =>
        normalizeHttpError(
          new Error('Invalid pagination.')
        )
      );
    }

    const params = new HttpParams()
      .set('page', page)
      .set('pageSize', pageSize);

    return this.api.get<ProviderListingPage>(
      ['provider', 'listings'],
      params
    );
  }

  getOwnListing(
    listingId: string
  ): Observable<ProviderListing> {

    const guidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (
      !guidPattern.test(listingId) ||
      listingId === '00000000-0000-0000-0000-000000000000'
    ) {
      return throwError(() =>
        normalizeHttpError(
          new Error('Invalid listing identifier.')
        )
      );
    }

    return this.api.get<ProviderListing>([
      'provider',
      'listings',
      listingId
    ]);
  }
}
