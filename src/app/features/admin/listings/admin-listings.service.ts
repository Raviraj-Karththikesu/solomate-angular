import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { defer, map, type Observable } from 'rxjs';
import { API_CONFIG, buildApiUrl } from '../../../core/config/api.config';
import { AuthService } from '../../../core/services/auth.service';
import { ROLES } from '../../../core/models/auth.models';
import {
  createListingReview, parseListing, parseListingPage, statusAfter, validateListingQuery, validListingId,
  type AdminListing, type AdminListingPage, type AdminListingQuery, type ListingDecision, type ListingEdit, type ListingManageStatus,
} from './admin-listings.models';

@Injectable({ providedIn: 'root' })
export class AdminListingsService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);
  private readonly auth = inject(AuthService);

  private requireAdministrator(): void {
    const session = this.auth.currentState();
    if (session.status !== 'authenticated' || session.user.role !== ROLES.administrator) {
      throw new Error('Administrator session required.');
    }
  }

  getListings(query: AdminListingQuery): Observable<AdminListingPage> {
    return defer(() => {
      this.requireAdministrator();
      validateListingQuery(query);
      const url = buildApiUrl(this.config, 'v1', 'admin', 'listings');
      let params = new HttpParams().set('page', query.page).set('pageSize', query.pageSize);
      if (query.status !== undefined) params = params.set('status', query.status);
      if (query.search?.trim()) params = params.set('search', query.search.trim());
      return this.http.get<unknown>(url, { params }).pipe(map(parseListingPage), map(result => {
        if (result.page !== query.page || result.pageSize !== query.pageSize) throw new Error('Unexpected listing page.');
        return result;
      }));
    });
  }

  /** The listing's image as a blob (sent with the admin's token; pending listings are not public). */
  getImage(listing: AdminListing): Observable<Blob> {
    return defer(() => {
      this.requireAdministrator();
      if (!listing.imageMediaId || !validListingId(listing.imageMediaId)) throw new Error('No listing image.');
      const url = buildApiUrl(this.config, 'v1', 'admin', 'listings', listing.listingId, 'media', listing.imageMediaId);
      return this.http.get(url, { responseType: 'blob' });
    });
  }

  /** Publish, unpublish, delete (Archived) or restore a listing. */
  setStatus(listing: AdminListing, targetStatus: ListingManageStatus, reason: string): Observable<AdminListing> {
    return defer(() => {
      this.requireAdministrator();
      const url = buildApiUrl(this.config, 'v1', 'admin', 'listings', listing.listingId, 'status');
      return this.http.post<unknown>(url, { targetStatus, reason: reason.trim(), expectedVersion: listing.version }).pipe(map(parseListing));
    });
  }

  updateListing(listing: AdminListing, edit: ListingEdit): Observable<AdminListing> {
    return defer(() => {
      this.requireAdministrator();
      const url = buildApiUrl(this.config, 'v1', 'admin', 'listings', listing.listingId);
      return this.http.put<unknown>(url, {
        title: edit.title.trim(), listingType: edit.listingType.trim(),
        description: edit.description.trim() || null, locationLabel: edit.locationLabel.trim() || null,
        priceMin: edit.priceMin, priceMax: edit.priceMax,
        currencyCode: edit.currencyCode.trim().toUpperCase() || null, expectedVersion: listing.version,
      }).pipe(map(parseListing));
    });
  }

  reviewListing(listing: AdminListing, decision: ListingDecision, reason: string): Observable<AdminListing> {
    return defer(() => {
      this.requireAdministrator();
      const body = createListingReview(listing, decision, reason);
      const url = buildApiUrl(this.config, 'v1', 'admin', 'listings', listing.listingId, 'review');
      return this.http.post<unknown>(url, body).pipe(map(parseListing), map(result => {
        if (result.listingId.toLowerCase() !== listing.listingId.toLowerCase() ||
            result.status !== statusAfter(decision) || result.version === listing.version) {
          throw new Error('Unexpected listing review response.');
        }
        return result;
      }));
    });
  }
}
