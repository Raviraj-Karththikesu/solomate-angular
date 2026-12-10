export type ProviderProfileStatus =
  | 'Draft'
  | 'PendingReview'
  | 'Approved'
  | 'ChangesRequested'
  | 'Rejected'
  | 'Suspended';

export interface ProviderProfile {
  providerId: string;
  businessName: string;
  description: string | null;
  categoryId?: string | null;
  categoryName?: string | null;
  locationLabel?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  status: ProviderProfileStatus;
  version: string;
  allowedEditFields: readonly string[];
  reviewFeedback: string | null;
}

/** Optional business details; on update an empty string or null clears one. */
export interface ProviderBusinessDetails {
  categoryId?: string | null;
  locationLabel?: string;
  contactEmail?: string;
  contactPhone?: string;
}

export interface CreateProviderProfileRequest extends ProviderBusinessDetails {
  businessName: string;
  description?: string;
}

export interface UpdateProviderProfileRequest extends ProviderBusinessDetails {
  businessName?: string;
  description?: string;
  expectedVersion: string;
}
