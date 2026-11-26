import {
  computed,
  effect,
  inject,
  signal
} from '@angular/core';

import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';

import { API_CONFIG } from '../../../core/config/api.config';
import { ROLES, type AuthState } from '../../../core/models/auth.models';
import { AuthService } from '../../../core/services/auth.service';

import { ProviderListingService } from './provider-listing.service';
import { ProviderProfileService } from './provider-profile.service';
import { ProviderCategoryService } from './provider-category.service';

import type { ProviderListing } from '../models/provider-listing.model';
import type { ProviderProfile } from '../models/provider-profile.model';
import type { ServiceCategory } from '../models/service-category.model';

interface ListingRequest {
  session: AuthState;
  id: string | null;
}

type ListingRecordView =
  | { kind: 'unavailable' }
  | { kind: 'loading' }
  | { kind: 'invalid-id' }
  | { kind: 'not-found' }
  | { kind: 'error'; message: string }
  | {
      kind: 'ready';
      listing: ProviderListing;
      profile: ProviderProfile;
      categories: readonly ServiceCategory[];
    };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value);
}

export function validListingGuid(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) &&
    value !== '00000000-0000-0000-0000-000000000000';
}

export function validRecordVersion(value: unknown): value is string {

  if (
    typeof value !== 'string' ||
    !/^[A-Za-z0-9+/]{11}=$/.test(value)
  ) {
    return false;
  }

  try {
    const decoded = atob(value);

    return decoded.length === 8 &&
      btoa(decoded) === value;

  } catch {
    return false;
  }
}

function nullableText(
  value: unknown,
  max = Number.MAX_SAFE_INTEGER
): boolean {

  return value === null ||
    (
      typeof value === 'string' &&
      value.length <= max
    );
}

function validPrice(value: unknown): value is number | null {

  return value === null ||
    (
      typeof value === 'number' &&
      Number.isFinite(value) &&
      value >= 0
    );
}

export function validProfile(value: unknown): value is ProviderProfile {

  return record(value) &&
    validListingGuid(value['providerId']) &&
    typeof value['businessName'] === 'string' &&
    value['businessName'].trim().length > 0 &&
    value['businessName'].length <= 150 &&
    nullableText(value['description'], 2000) &&
    typeof value['status'] === 'string' &&
    [
      'Draft',
      'PendingReview',
      'Approved',
      'ChangesRequested',
      'Rejected',
      'Suspended'
    ].includes(value['status']) &&
    validRecordVersion(value['version']) &&
    Array.isArray(value['allowedEditFields']) &&
    value['allowedEditFields'].every(
      field => typeof field === 'string'
    ) &&
    nullableText(value['reviewFeedback']);
}

export function validListing(
  value: unknown
): value is ProviderListing {

  if (!record(value)) {
    return false;
  }

  const min = value['priceMin'];
  const max = value['priceMax'];

  return validListingGuid(value['listingId']) &&
    validListingGuid(value['providerId']) &&
    validListingGuid(value['categoryId']) &&
    typeof value['title'] === 'string' &&
    value['title'].trim().length > 0 &&
    value['title'].length <= 150 &&
    typeof value['listingType'] === 'string' &&
    value['listingType'].trim().length > 0 &&
    value['listingType'].length <= 50 &&
    nullableText(value['description'], 2000) &&
    nullableText(value['locationLabel'], 200) &&
    validPrice(min) &&
    validPrice(max) &&
    (min === null || max === null || min <= max) &&
    (
      value['currencyCode'] === null ||
      (
        typeof value['currencyCode'] === 'string' &&
        /^[A-Z]{3}$/.test(value['currencyCode'])
      )
    ) &&
    typeof value['status'] === 'string' &&
    [
      'Draft',
      'PendingReview',
      'Published',
      'ChangesRequested',
      'Rejected',
      'Unpublished',
      'Archived'
    ].includes(value['status']) &&
    validRecordVersion(value['version']) &&
    nullableText(value['reviewFeedback']) &&
    typeof value['updatedAt'] === 'string' &&
    Number.isFinite(Date.parse(value['updatedAt']));
}

export function validCategories(
  value: unknown
): value is readonly ServiceCategory[] {

  return Array.isArray(value) &&
    value.every(item =>
      record(item) &&
      validListingGuid(item['categoryId']) &&
      typeof item['name'] === 'string' &&
      typeof item['slug'] === 'string' &&
      item['isActive'] === true
    ) &&
    new Set(value.map(item =>
      item.categoryId.toLowerCase()
    )).size === value.length;
}

function safeError(error: unknown): ListingRecordView {

  const status = record(error)
    ? error['status']
    : null;

  switch (status) {

    case 404:
      return { kind: 'not-found' };

    case 401:
      return {
        kind: 'error',
        message: 'Authentication is required.'
      };

    case 403:
      return {
        kind: 'error',
        message: 'You do not have access to this listing.'
      };

    case 0:
    case 503:
      return {
        kind: 'error',
        message: 'The listing service is temporarily unavailable.'
      };

    default:
      return {
        kind: 'error',
        message: 'Listing information could not be loaded.'
      };
  }
}

// Create one loader per component instance.
// Requests are disposed with their owning component.
export function createListingRecordLoader() {

  const config = inject(API_CONFIG);
  const configured = !!config.baseUrl;
  const revision = signal(0);

  const result = signal<{
    request: ListingRequest;
    view: ListingRecordView;
  } | null>(null);

  if (!configured) {

    return {
      configured,
      reload: () => {},
      view: computed<ListingRecordView>(() => ({
        kind: 'unavailable'
      }))
    };

  }

  const auth = inject(AuthService);
  const route = inject(ActivatedRoute);

  const listings = inject(ProviderListingService);
  const profiles = inject(ProviderProfileService);
  const categories = inject(ProviderCategoryService);

  const params = toSignal(route.paramMap, {
    initialValue: route.snapshot.paramMap
  });

  const request = computed<ListingRequest | null>(() => {

    revision();

    const session = auth.state();

    if (
      session.status !== 'authenticated' ||
      session.user.role !== ROLES.provider ||
      Math.min(
        session.accessTokenExpiresAt,
        session.refreshTokenExpiresAt
      ) <= Date.now()
    ) {
      return null;
    }

    return {
      session,
      id: params().get('listingId')
    };

  });

  const view = computed<ListingRecordView>(() => {

    const current = request();
    const loaded = result();

    return current && loaded?.request === current
      ? loaded.view
      : { kind: 'unavailable' };

  });

  effect(onCleanup => {

    const current = request();

    result.set(null);

    if (!current) {
      return;
    }

    const id = current.id;

    if (!validListingGuid(id)) {

      result.set({
        request: current,
        view: { kind: 'invalid-id' }
      });

      return;
    }

    result.set({
      request: current,
      view: { kind: 'loading' }
    });

    const subscription = forkJoin({

      listing: listings.getOwnListing(id),
      profile: profiles.getOwnProfile(),
      categories: categories.getActiveCategories()

    }).subscribe({

      next: data => {

        if (
          request() !== current ||
          auth.state() !== current.session
        ) {
          return;
        }

        if (
          !validListing(data.listing) ||
          !validProfile(data.profile) ||
          !validCategories(data.categories) ||
          data.listing.listingId.toLowerCase() !== id.toLowerCase() ||
          data.listing.providerId.toLowerCase() !==
            data.profile.providerId.toLowerCase()
        ) {

          result.set({
            request: current,
            view: {
              kind: 'error',
              message: 'Listing identity or response validation failed.'
            }
          });

          return;
        }

        result.set({
          request: current,
          view: {
            kind: 'ready',
            ...data
          }
        });

      },

      error: (error: unknown) => {

        if (
          request() !== current ||
          auth.state() !== current.session
        ) {
          return;
        }

        result.set({
          request: current,
          view: safeError(error)
        });

      }

    });

    onCleanup(() => subscription.unsubscribe());

  });

  return {
    configured,
    reload: () => revision.update(value => value + 1),
    view
  };
}
