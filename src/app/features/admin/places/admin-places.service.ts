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
  /** Interest tags; older servers do not send them. */
  readonly interests?: readonly AdminInterest[];
  /** Photos travelers see; older servers do not send it. */
  readonly photoCount?: number;
}

/** An interest travelers filter places by in Trip Planning. */
export interface AdminInterest {
  readonly interestId: string;
  readonly name: string;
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
  readonly interestIds: readonly string[];
}

/** A photo travelers see for the place in the app. */
export interface PlacePhoto {
  readonly mediaId: string;
  readonly url: string;
  readonly sortOrder: number;
}

export interface AdminPlaceQuery {
  readonly search: string;
  readonly isActive: boolean | undefined;
  readonly interestId?: string;
  /** 'interests' or 'photos': only places still missing them. */
  readonly missing?: 'interests' | 'photos';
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
      if (query.interestId) {
        params = params.set('interestId', query.interestId);
      }
      if (query.missing === 'interests') {
        params = params.set('missingInterests', true);
      } else if (query.missing === 'photos') {
        params = params.set('missingPhotos', true);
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

  interests() {
    return defer(() => {
      this.requireAdmin();

      return this.http.get<readonly AdminInterest[]>(this.url('interests'));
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

  /** Public address of a place photo (no sign-in needed, like the place itself). */
  photoSrc(attractionId: string, mediaId: string): string {
    return buildApiUrl(this.config, 'v1', 'attractions', attractionId, 'photos', mediaId);
  }

  photos(id: string) {
    return defer(() => {
      this.requireAdmin();

      return this.http.get<readonly PlacePhoto[]>(this.url(id, 'photos'));
    });
  }

  addPhoto(id: string, file: File) {
    return defer(() => {
      this.requireAdmin();
      const form = new FormData();
      form.append('File', file, file.name);

      return this.http.post<PlacePhoto>(this.url(id, 'photos'), form);
    });
  }

  removePhoto(id: string, mediaId: string) {
    return defer(() => {
      this.requireAdmin();

      return this.http.delete<void>(this.url(id, 'photos', mediaId));
    });
  }
}
