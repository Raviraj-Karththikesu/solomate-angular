import {
  createListingRecordLoader,
  validRecordVersion
} from '../../services/listing-record.loader';

import {
  Component,
  computed,
  input
} from '@angular/core';

import {
  DatePipe,
  DecimalPipe
} from '@angular/common';

import { RouterLink } from '@angular/router';

import type {
  ProviderProfile
} from '../../models/provider-profile.model';

type ListingStatus =
  | 'Draft'
  | 'PendingReview'
  | 'Published'
  | 'ChangesRequested'
  | 'Rejected'
  | 'Unpublished'
  | 'Archived';

interface ProviderListingDetails {
  listingId: string;
  providerId: string;
  categoryId: string;
  title: string;
  listingType: string;
  description: string | null;
  locationLabel: string | null;
  priceMin: number | null;
  priceMax: number | null;
  currencyCode: string | null;
  status: ListingStatus;
  version: string;
  reviewFeedback: string | null;
  updatedAt: string;
}

interface ListingCategory {
  categoryId: string;
  name: string;
  isActive: boolean;
}

@Component({
  selector: 'app-listing-details',
  standalone: true,
  imports: [
    RouterLink,
    DatePipe,
    DecimalPipe
  ],
  templateUrl: './listing-details.html',
  styleUrl: './listing-details.scss'
})
export class ListingDetails {

  readonly listing =
    input<ProviderListingDetails | null>(null);

  readonly profile =
    input<ProviderProfile | null>(null);

  readonly categories =
    input<readonly ListingCategory[]>([]);

  private readonly loader = createListingRecordLoader();

  readonly view = this.loader.view;

  readonly displayListing = computed(() => {

    if (!this.loader.configured) {
      return this.listing();
    }

    const view = this.view();

    return view.kind === 'ready'
      ? view.listing
      : null;

  });

  readonly displayProfile = computed(() => {

    if (!this.loader.configured) {
      return this.profile();
    }

    const view = this.view();

    return view.kind === 'ready'
      ? view.profile
      : null;

  });

  readonly displayCategories = computed(() => {

    if (!this.loader.configured) {
      return this.categories();
    }

    const view = this.view();

    return view.kind === 'ready'
      ? view.categories
      : [];

  });

  readonly detailHeading = computed(() => {

    const view = this.view();

    if (view.kind === 'loading') {
      return 'Loading listing';
    }

    if (view.kind === 'error') {
      return 'Unable to load listing';
    }

    return 'Listing unavailable';

  });

  readonly detailNotice = computed(() => {

    const view = this.view();

    switch (view.kind) {

      case 'loading':
        return 'Loading your listing information...';

      case 'invalid-id':
        return 'The listing identifier is invalid.';

      case 'not-found':
        return 'The requested listing or required business information is unavailable.';

      case 'error':
        return view.message;

      default:
        return 'An authenticated, owned listing record is required to display listing details.';

    }

  });

  readonly ownedListing = computed(() => {
    const listing = this.displayListing();
    const profile = this.displayProfile();

    if (!listing || !profile ||
        listing.providerId.toLowerCase() !== profile.providerId.toLowerCase()) {
      return null;
    }

    return listing;
  });

  readonly categoryName = computed(() => {
    const listing = this.ownedListing();

    return this.displayCategories()
      .find(category =>
        category.categoryId === listing?.categoryId
      )?.name ?? 'Unavailable';
  });

  readonly canEdit = computed(() => {
    const listing = this.ownedListing();

    return !!listing &&
      this.displayProfile()?.status === 'Approved' &&
      listing.status === 'Draft' &&
      validRecordVersion(listing.version) &&
      this.displayCategories().some(category => category.isActive);
  });

  readonly editableListing = computed(() =>
    this.canEdit() ? this.ownedListing() : null
  );

  readonly statusLabels: Record<ListingStatus, string> = {
    Draft: 'Draft',
    PendingReview: 'Pending review',
    Published: 'Published',
    ChangesRequested: 'Changes requested',
    Rejected: 'Rejected',
    Unpublished: 'Unpublished',
    Archived: 'Archived'
  };
}
