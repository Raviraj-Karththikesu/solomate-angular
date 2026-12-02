import {
  createListingRecordLoader,
  validRecordVersion
} from '../../services/listing-record.loader';

import {
  Component,
  Injector,
  computed,
  inject,
  input,
  signal
} from '@angular/core';

import {
  DatePipe,
  DecimalPipe
} from '@angular/common';

import { RouterLink } from '@angular/router';

import type {
  ProviderProfile
} from '../../models/provider-profile.model';

import { ProviderApiService } from '../../services/provider-api.service';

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

  private readonly injector = inject(Injector);

  private readonly loader = createListingRecordLoader();

  /** The listing as returned by a successful submission (newer than the loaded one). */
  private readonly submitted = signal<ProviderListingDetails | null>(null);

  readonly submitting = signal(false);

  readonly submitMessage = signal<string | null>(null);

  readonly view = this.loader.view;

  readonly displayListing = computed(() => {

    const submitted = this.submitted();

    if (!this.loader.configured) {
      return submitted ?? this.listing();
    }

    const view = this.view();

    if (view.kind !== 'ready') {
      return null;
    }

    return submitted &&
      submitted.listingId === view.listing.listingId
      ? submitted
      : view.listing;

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

  readonly canSubmit = computed(() => {
    const listing = this.ownedListing();

    return this.loader.configured &&
      !!listing &&
      this.displayProfile()?.status === 'Approved' &&
      (listing.status === 'Draft' ||
        listing.status === 'ChangesRequested' ||
        listing.status === 'Unpublished') &&
      !!listing.description?.trim() &&
      !!listing.locationLabel?.trim() &&
      validRecordVersion(listing.version) &&
      !this.submitting();
  });

  readonly submitBlockedReason = computed(() => {
    const listing = this.ownedListing();

    if (
      listing &&
      this.displayProfile()?.status === 'Approved' &&
      (listing.status === 'Draft' ||
        listing.status === 'ChangesRequested' ||
        listing.status === 'Unpublished') &&
      (!listing.description?.trim() || !listing.locationLabel?.trim())
    ) {
      return 'Add a description and a location before submitting for review.';
    }

    return null;
  });

  submitForReview(): void {
    const listing = this.ownedListing();

    if (!listing || !this.canSubmit()) {
      return;
    }

    this.submitting.set(true);
    this.submitMessage.set(null);

    this.injector
      .get(ProviderApiService)
      .post<ProviderListingDetails>(
        ['provider', 'listings', listing.listingId, 'submit'],
        { expectedVersion: listing.version }
      )
      .subscribe({
        next: updated => {
          this.submitted.set(updated);
          this.submitting.set(false);
          this.submitMessage.set(
            'Submitted. An administrator will review this listing.'
          );
        },
        error: () => {
          this.submitting.set(false);
          this.submitMessage.set(
            'Submission could not be completed. Reload the listing and try again.'
          );
        }
      });
  }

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
