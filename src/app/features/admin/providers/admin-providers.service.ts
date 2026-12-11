import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { defer, map, type Observable } from 'rxjs';
import { API_CONFIG, buildApiUrl } from '../../../core/config/api.config';
import { AuthService } from '../../../core/services/auth.service';
import { ROLES } from '../../../core/models/auth.models';
import {
  parseProvider, parseProviderPage, validateProviderQuery, validProviderId, createProviderReview,
  type AdminProvider, type AdminProviderPage, type AdminProviderQuery, type ProviderDecision, type ProviderManageStatus,
} from './admin-providers.models';
@Injectable({ providedIn: 'root' })
export class AdminProvidersService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);
  private readonly auth = inject(AuthService);
  private requireAdministrator(): void {
    const session = this.auth.currentState();
    if (session.status !== 'authenticated' || session.user.role !== ROLES.administrator) {
      throw new Error('Administrator session required.');
    }
  }
  getProviders(query: AdminProviderQuery): Observable<AdminProviderPage> {
    return defer(() => {
      this.requireAdministrator();
      validateProviderQuery(query);
      const url = buildApiUrl(this.config, 'v1', 'admin', 'provider-profiles');
      let params = new HttpParams().set('page', query.page).set('pageSize', query.pageSize).set('sort', query.sort);
      if (query.search?.trim()) params = params.set('search', query.search.trim());
      if (query.status !== undefined) params = params.set('status', query.status);
      return this.http.get<unknown>(url, { params }).pipe(map(parseProviderPage), map(result => {
        if (result.page !== query.page || result.pageSize !== query.pageSize) throw new Error('Unexpected provider page.');
        return result;
      }));
    });
  }
  getProviderById(id: string): Observable<AdminProvider> {
    return defer(() => {
      this.requireAdministrator();
      if (!validProviderId(id)) throw new Error('Invalid provider identifier.');
      return this.http.get<unknown>(buildApiUrl(this.config, 'v1', 'admin', 'provider-profiles', id)).pipe(
        map(parseProvider), map(result => {
          if (result.providerId.toLowerCase() !== id.toLowerCase()) throw new Error('Unexpected provider record.');
          return result;
        }),
      );
    });
  }
  /** Suspend, reinstate, approve or reopen a business. */
  setStatus(provider: AdminProvider, targetStatus: ProviderManageStatus, reason: string): Observable<AdminProvider> {
    return defer(() => {
      this.requireAdministrator();
      const url = buildApiUrl(this.config, 'v1', 'admin', 'provider-profiles', provider.providerId, 'status');
      return this.http.post<unknown>(url, { targetStatus, reason: reason.trim(), expectedVersion: provider.version }).pipe(map(parseProvider));
    });
  }
  reviewProvider(provider: AdminProvider, decision: ProviderDecision, reason: string): Observable<AdminProvider> {
    return defer(() => {
      this.requireAdministrator();
      const body = createProviderReview(provider, decision, reason);
      const url = buildApiUrl(this.config, 'v1', 'admin', 'provider-profiles', provider.providerId, 'review');
      return this.http.post<unknown>(url, body).pipe(map(parseProvider), map(result => {
        if (result.providerId.toLowerCase() !== provider.providerId.toLowerCase() ||
            result.status !== decision || result.version === provider.version) throw new Error('Unexpected provider review response.');
        return result;
      }));
    });
  }
}