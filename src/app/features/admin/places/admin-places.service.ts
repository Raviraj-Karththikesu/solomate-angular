import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { defer } from 'rxjs';

import { API_CONFIG, buildApiUrl } from '../../../core/config/api.config';
import { AuthService } from '../../../core/services/auth.service';
import { ROLES } from '../../../core/models/auth.models';

/** A catalogue place (the same place Trip Planning and Local Lens use). */
export interface AdminPlace {
  readonly attractionId: string;
  readonly districtId: string;
  readonly districtName: string;
  readonly name: string;
  readonly description: string | null;
  readonly latitude: number;
  readonly longitude: number;
  readonly defaultVisitMinutes: number | null;
  readonly hoursSource: string | null;
  readonly isActive: boolean;
}

export interface AdminPlacePage {
  readonly items: readonly AdminPlace[];
  readonly totalCount: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface AdminDistrict {
  readonly districtId: string;
  readonly name: string;
}

export interface AdminPlaceWrite {
  readonly districtId: string;
  readonly name: string;
  readonly description: string | null;
  readonly latitude: number;
  readonly longitude: number;
  readonly defaultVisitMinutes: number | null;
  readonly hoursSource: string | null;
}

export interface AdminPlaceQuery {
  readonly search: string;
  readonly isActive: boolean | undefined;
  readonly page: number;
  readonly pageSize: number;
}

/** Catalogue place management. Administrator session only; the server enforces it again. */
@Injectable({ providedIn: 'root' })
export class AdminPlacesService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);
  private readonly auth = inject(AuthService);

  private requireAdmin(): void {
    const session = this.auth.currentState();

    if (
      session.status !== 'authenticated' ||
      session.user.role !== ROLES.administrator
    ) {
      throw new Error('Administrator session required.');
    }
  }

  private url(...segments: string[]): string {
    return buildApiUrl(this.config, 'v1', 'admin', 'places', ...segments);
  }

  list(query: AdminPlaceQuery) {
    return defer(() => {
      this.requireAdmin();
      let params = new HttpParams()
        .set('page', query.page)
        .set('pageSize', query.pageSize);
      if (query.search.trim()) {
        params = params.set('search', query.search.trim().slice(0, 100));
      }
      if (query.isActive !== undefined) {
        params = params.set('isActive', query.isActive);
      }

      return this.http.get<AdminPlacePage>(this.url(), { params });
    });
  }

  districts() {
    return defer(() => {
      this.requireAdmin();

      return this.http.get<readonly AdminDistrict[]>(this.url('districts'));
    });
  }

  create(body: AdminPlaceWrite) {
    return defer(() => {
      this.requireAdmin();

      return this.http.post<AdminPlace>(this.url(), body);
    });
  }

  update(id: string, body: AdminPlaceWrite) {
    return defer(() => {
      this.requireAdmin();

      return this.http.put<AdminPlace>(this.url(id), body);
    });
  }

  setStatus(id: string, isActive: boolean) {
    return defer(() => {
      this.requireAdmin();

      return this.http.patch<AdminPlace>(this.url(id, 'status'), { isActive });
    });
  }
}
