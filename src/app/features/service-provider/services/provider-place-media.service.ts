import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, defer } from 'rxjs';

import { API_CONFIG, buildApiUrl } from '../../../core/config/api.config';
import type {
  ProviderListingMedia,
  ProviderPlace
} from '../models/provider-place.model';

/**
 * Place link and image calls for one Local Lens listing. The place list is the
 * shared catalogue (the same places Trip Planning uses). Uploads use the
 * existing provider media endpoint and its server-side limits; the browser
 * only previews the file before it is sent.
 */
@Injectable({ providedIn: 'root' })
export class ProviderPlaceMediaService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);

  private url(...segments: string[]): string {
    return buildApiUrl(this.config, 'v1', 'provider', ...segments);
  }

  searchPlaces(search: string): Observable<readonly ProviderPlace[]> {
    let params = new HttpParams();
    const term = search.trim();
    if (term) {
      params = params.set('search', term.slice(0, 100));
    }

    return defer(() =>
      this.http.get<readonly ProviderPlace[]>(this.url('places'), { params })
    );
  }

  /** Sets or clears the catalogue place of a draft listing. */
  setPlace(
    listingId: string,
    attractionId: string | null,
    expectedVersion: string
  ): Observable<unknown> {
    return defer(() =>
      this.http.patch(this.url('listings', listingId), {
        attractionId,
        expectedVersion
      })
    );
  }

  /** Drops (or moves) the listing's map pin. */
  setLocation(
    listingId: string,
    latitude: number,
    longitude: number
  ): Observable<unknown> {
    return defer(() =>
      this.http.put(this.url('listings', listingId, 'location'), {
        latitude,
        longitude
      })
    );
  }

  listMedia(listingId: string): Observable<readonly ProviderListingMedia[]> {
    return defer(() =>
      this.http.get<readonly ProviderListingMedia[]>(
        this.url('listings', listingId, 'media')
      )
    );
  }

  upload(
    listingId: string,
    file: File,
    expectedVersion: string
  ): Observable<unknown> {
    const form = new FormData();
    form.append('file', file, file.name);
    form.append('expectedVersion', expectedVersion);

    return defer(() =>
      this.http.post(this.url('listings', listingId, 'media'), form)
    );
  }

  remove(
    listingId: string,
    mediaId: string,
    expectedVersion: string
  ): Observable<unknown> {
    return defer(() =>
      this.http.delete(this.url('listings', listingId, 'media', mediaId), {
        params: new HttpParams().set('expectedVersion', expectedVersion)
      })
    );
  }

  /** The image bytes (owner only); shown as a thumbnail after a reload. */
  content(listingId: string, mediaId: string): Observable<Blob> {
    return defer(() =>
      this.http.get(
        this.url('listings', listingId, 'media', mediaId, 'content'),
        { responseType: 'blob' }
      )
    );
  }
}
