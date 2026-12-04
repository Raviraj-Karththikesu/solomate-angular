export type ProviderListingStatus =
  | 'Draft'
  | 'PendingReview'
  | 'Published'
  | 'ChangesRequested'
  | 'Rejected'
  | 'Unpublished'
  | 'Archived';

export interface ProviderListing {
  readonly listingId: string;
  readonly providerId: string;
  readonly categoryId: string;
  readonly attractionId?: string | null;
  readonly listingType: string;
  readonly title: string;
  readonly description: string | null;
  readonly locationLabel: string | null;
  /** Map pin the provider dropped (null when none). */
  readonly latitude?: number | null;
  readonly longitude?: number | null;
  readonly priceMin: number | null;
  readonly priceMax: number | null;
  readonly currencyCode: string | null;
  readonly status: ProviderListingStatus;
  readonly version: string;
  readonly reviewFeedback: string | null;
  readonly updatedAt: string;
}

export interface ProviderListingPage {
  readonly items: readonly ProviderListing[];
  readonly page: number;
  readonly pageSize: number;
  readonly totalCount: number;
}

export interface CreateProviderListingRequest {
  readonly categoryId: string;
  readonly listingType: string;
  readonly title: string;
  readonly description?: string | null;
  readonly locationLabel?: string | null;
  readonly priceMin?: number | null;
  readonly priceMax?: number | null;
  readonly currencyCode?: string | null;
}

export interface UpdateProviderListingRequest {
  readonly expectedVersion: string;
  readonly categoryId?: string;
  readonly title?: string;
  readonly description?: string;
  readonly locationLabel?: string;
  readonly priceMin?: number;
  readonly priceMax?: number;
  readonly currencyCode?: string;
}
