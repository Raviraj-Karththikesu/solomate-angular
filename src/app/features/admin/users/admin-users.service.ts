import {
  HttpClient,
  HttpParams,
} from '@angular/common/http';

import { Injectable, inject } from '@angular/core';

import { defer, map, type Observable } from 'rxjs';

import {
  API_CONFIG,
  buildApiUrl,
} from '../../../core/config/api.config';

import { AuthService } from '../../../core/services/auth.service';
import { ROLES } from '../../../core/models/auth.models';

import {
  parseUserDetail,
  isValidUserId,
  createReactivationRequest,
  createSuspensionRequest,
  type AdminUserDetail,
  validateUserQuery,
  parseUserPage,
  type AdminUserPage,
  type AdminUserQuery,
} from './admin-users.models';

@Injectable({ providedIn: 'root' })
export class AdminUsersService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);
  private readonly auth = inject(AuthService);

  getUsers(query: AdminUserQuery): Observable<AdminUserPage> {
    return defer(() => {
      const session = this.auth.currentState();

      if (
        session.status !== 'authenticated' ||
        session.user.role !== ROLES.administrator
      ) {
        throw new Error('Administrator session required.');
      }

      validateUserQuery(query);

      const url = buildApiUrl(
        this.config,
        'v1',
        'admin',
        'users',
      );

      let params = new HttpParams()
        .set('page', query.page)
        .set('pageSize', query.pageSize)
        .set('sort', query.sort);

      const search = query.search?.trim();

      if (search) {
        params = params.set('search', search);
      }

      if (query.role !== undefined) {
        params = params.set('role', query.role);
      }

      if (query.isActive !== undefined) {
        params = params.set('isActive', query.isActive);
      }

      return this.http.get<unknown>(
        url,
        { params },
      ).pipe(
        map(parseUserPage),
        map(result => {
          if (
            result.page !== query.page ||
            result.pageSize !== query.pageSize
          ) {
            throw new Error('Unexpected user page.');
          }

          return result;
        }),
      );
    });
  }

  getUserById(userId: string): Observable<AdminUserDetail> {
    return defer(() => {
      const session = this.auth.currentState();

      if (
        session.status !== 'authenticated' ||
        session.user.role !== ROLES.administrator ||
        !isValidUserId(userId)
      ) {
        throw new Error('Invalid user detail request.');
      }

      const url = buildApiUrl(
        this.config,
        'v1',
        'admin',
        'users',
        userId,
      );

      return this.http.get<unknown>(url).pipe(
        map(parseUserDetail),
        map(result => {
          if (
            result.userId.toLowerCase() !== userId.toLowerCase()
          ) {
            throw new Error('Unexpected user detail.');
          }

          return result;
        }),
      );
    });
  }

  suspendTraveler(
    user: AdminUserDetail,
    reason: string,
  ): Observable<AdminUserDetail> {
    return defer(() => {
      const session = this.auth.currentState();

      if (
        session.status !== 'authenticated' ||
        session.user.role !== ROLES.administrator
      ) {
        throw new Error('Administrator session required.');
      }

      const request = createSuspensionRequest(
        user,
        session.user.userId,
        reason,
      );

      const url = buildApiUrl(
        this.config,
        'v1',
        'admin',
        'users',
        user.userId,
        'status',
      );

      return this.http.patch<unknown>(
        url,
        request,
      ).pipe(
        map(parseUserDetail),
        map(result => {
          if (
            result.userId.toLowerCase() !==
              user.userId.toLowerCase() ||
            result.role !== 'Traveler' ||
            result.isActive !== false ||
            result.version === user.version
          ) {
            throw new Error('Unexpected account status response.');
          }

          return result;
        }),
      );
    });
  }

  /** Gives a suspended traveler access again (needs the server setting that allows it). */
  reactivateTraveler(
    user: AdminUserDetail,
    reason: string,
  ): Observable<AdminUserDetail> {
    return defer(() => {
      const session = this.auth.currentState();

      if (
        session.status !== 'authenticated' ||
        session.user.role !== ROLES.administrator
      ) {
        throw new Error('Administrator session required.');
      }

      const request = createReactivationRequest(
        user,
        session.user.userId,
        reason,
      );

      const url = buildApiUrl(
        this.config,
        'v1',
        'admin',
        'users',
        user.userId,
        'status',
      );

      return this.http.patch<unknown>(url, request).pipe(
        map(parseUserDetail),
        map(result => {
          if (
            result.userId.toLowerCase() !==
              user.userId.toLowerCase() ||
            result.role !== 'Traveler' ||
            result.isActive !== true ||
            result.version === user.version
          ) {
            throw new Error('Unexpected account status response.');
          }

          return result;
        }),
      );
    });
  }
}
