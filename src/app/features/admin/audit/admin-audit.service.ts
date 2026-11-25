import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { defer, map } from 'rxjs';

import {
  API_CONFIG, buildApiUrl,
} from '../../../core/config/api.config';

import { AuthService } from '../../../core/services/auth.service';
import { ROLES } from '../../../core/models/auth.models';

import {
  type AdminAuditQuery,
  validateAuditQuery,
  parseAuditPage,
} from './admin-audit.models';

@Injectable({ providedIn: 'root' })
export class AdminAuditService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);
  private readonly auth = inject(AuthService);

  getAuditEvents(query: AdminAuditQuery) {
    return defer(() => {
      const session = this.auth.currentState();

      if (
        session.status !== 'authenticated' ||
        session.user.role !== ROLES.administrator
      ) {
        throw new Error('Administrator session required.');
      }

      validateAuditQuery(query);

      let params = new HttpParams()
        .set('page', query.page)
        .set('pageSize', query.pageSize)
        .set('sortBy', query.sortBy)
        .set('sortDirection', query.sortDirection);

      if (query.actorUserId !== undefined) {
        params = params.set('actorUserId', query.actorUserId);
      }

      if (query.action !== undefined) {
        params = params.set('action', query.action);
      }

      if (query.targetType !== undefined) {
        params = params.set('targetType', query.targetType);
      }

      if (query.targetId !== undefined) {
        params = params.set('targetId', query.targetId);
      }

      if (query.fromUtc !== undefined) {
        params = params.set('fromUtc', query.fromUtc);
      }

      if (query.toUtc !== undefined) {
        params = params.set('toUtc', query.toUtc);
      }

      const url = buildApiUrl(
        this.config, 'v1', 'admin', 'audit-events',
      );

      return this.http.get<unknown>(url, { params }).pipe(
        map(parseAuditPage),
        map(result => {
          if (
            result.page !== query.page ||
            result.pageSize !== query.pageSize ||
            this.auth.currentState() !== session
          ) {
            throw new Error('Unexpected audit response.');
          }

          for (const item of result.items) {
            if (
              (query.actorUserId !== undefined &&
                item.actorUserId.toLowerCase() !==
                  query.actorUserId.toLowerCase()) ||
              (query.targetId !== undefined &&
                item.targetId?.toLowerCase() !==
                  query.targetId.toLowerCase()) ||
              (query.action !== undefined &&
                item.action !== query.action) ||
              (query.targetType !== undefined &&
                item.targetType !== query.targetType)
            ) {
              throw new Error('Unexpected audit filter result.');
            }
          }

          return result;
        }),
      );
    });
  }
}