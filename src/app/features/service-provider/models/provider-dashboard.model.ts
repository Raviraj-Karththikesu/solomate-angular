import type {
  ProviderProfileStatus
} from './provider-profile.model';

export interface ProviderDashboardSummary {
  readonly providerId: string;
  readonly businessName: string;
  readonly profileStatus: ProviderProfileStatus;
  readonly totalListings: number;
  readonly draftListings: number;
  readonly pendingReviewListings: number;
  readonly publishedListings: number;
  readonly changesRequestedListings: number;
  readonly rejectedListings: number;
  readonly archivedListings: number;
  readonly unpublishedListings: number;
}
