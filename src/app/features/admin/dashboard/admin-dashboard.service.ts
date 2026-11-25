import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { defer, map, type Observable } from 'rxjs';

import {
  API_CONFIG,
  buildApiUrl,
} from '../../../core/config/api.config';

import { AuthService } from '../../../core/services/auth.service';
import { ROLES } from '../../../core/models/auth.models';

import {
  parseDashboardSummary,
  type DashboardSummary,
} from './admin-dashboard.models';

@Injectable({ providedIn: 'root' })
export class AdminDashboardService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);
  private readonly auth = inject(AuthService);

  getSummary(): Observable<DashboardSummary> {
    return defer(() => {
      const state = this.auth.currentState();

      if (
        state.status !== 'authenticated' ||
        state.user.role !== ROLES.administrator
      ) {
        throw new Error('Administrator session required.');
      }

      const url = buildApiUrl(
        this.config,
        'v1',
        'admin',
        'dashboard',
        'summary',
      );

      return this.http.get<unknown>(url).pipe(
        map(parseDashboardSummary),
      );
    });
  }
}