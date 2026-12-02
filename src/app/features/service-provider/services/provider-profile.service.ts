import { Injectable, inject } from '@angular/core';

import { Observable, throwError } from 'rxjs';

import { ProviderApiService } from './provider-api.service';

import {
  normalizeHttpError
} from '../../../core/services/http-error';

import type {
  ProviderProfile,
  CreateProviderProfileRequest,
  UpdateProviderProfileRequest
} from '../models/provider-profile.model';

import {
  validateCreateProfile,
  buildCreateProfileBody,
  validateUpdateProfile,
  buildUpdateProfileBody
} from './profile-mutation.validation';

@Injectable({ providedIn: 'root' })
export class ProviderProfileService {

  private readonly api = inject(ProviderApiService);

  getOwnProfile(): Observable<ProviderProfile> {

    return this.api.get<ProviderProfile>([
      'provider',
      'me'
    ]);

  }

  createOwnProfile(
    request: CreateProviderProfileRequest
  ): Observable<ProviderProfile> {

    if (validateCreateProfile(request).length > 0) {

      return throwError(() =>
        normalizeHttpError(
          new Error('Invalid profile creation request.')
        )
      );

    }

    return this.api.post<ProviderProfile>(
      ['provider', 'me'],
      buildCreateProfileBody(request)
    );

  }

  /** Sends the profile for administrator review (Draft or ChangesRequested only). */
  submitOwnProfile(expectedVersion: string): Observable<ProviderProfile> {

    return this.api.post<ProviderProfile>(
      ['provider', 'me', 'submit'],
      { expectedVersion }
    );

  }

  updateOwnProfile(
    request: UpdateProviderProfileRequest
  ): Observable<ProviderProfile> {

    if (validateUpdateProfile(request).length > 0) {

      return throwError(() =>
        normalizeHttpError(
          new Error('Invalid profile update request.')
        )
      );

    }

    return this.api.patch<ProviderProfile>(
      ['provider', 'me'],
      buildUpdateProfileBody(request)
    );

  }

}
