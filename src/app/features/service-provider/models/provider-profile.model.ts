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
  status: ProviderProfileStatus;
  version: string;
  allowedEditFields: readonly string[];
  reviewFeedback: string | null;
}

export interface CreateProviderProfileRequest {
  businessName: string;
  description?: string;
}

export interface UpdateProviderProfileRequest {
  businessName?: string;
  description?: string;
  expectedVersion: string;
}
