/** An active catalogue place a provider may attach Local Lens content to. */
export interface ProviderPlace {
  readonly attractionId: string;
  readonly name: string;
  readonly districtName: string;
  /** The place's location (older servers may omit it). */
  readonly latitude?: number;
  readonly longitude?: number;
}

/** Metadata of an uploaded listing image (the bytes are fetched separately). */
export interface ProviderListingMedia {
  readonly mediaId: string;
  readonly listingId: string;
  readonly mediaType: string;
  readonly sortOrder: number;
}
