import type {
  CreateProviderListingRequest
} from '../models/provider-listing.model';

function requiredText(
  value: unknown,
  maximum: number
): value is string {

  return typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= maximum;
}

function optionalText(
  value: unknown,
  maximum: number
): boolean {

  return value === null ||
    value === undefined ||
    (
      typeof value === 'string' &&
      value.length <= maximum
    );
}

export function validDraftPrice(
  value: unknown
): value is number | null | undefined {

  if (value === null || value === undefined) {
    return true;
  }

  return typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    value < 2 ** 46 &&
    Number.isSafeInteger(Math.round(value * 100)) &&
    Number(value.toFixed(2)) === value;
}

export function validateCreateListing(
  request: CreateProviderListingRequest
): readonly string[] {

  const errors: string[] = [];

  if (!request || typeof request !== 'object') {
    return ['Invalid listing request.'];
  }

  if (
    typeof request.categoryId !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      .test(request.categoryId) ||
    request.categoryId ===
      '00000000-0000-0000-0000-000000000000'
  ) {
    errors.push('Select a valid service category.');
  }

  if (!requiredText(request.title, 150)) {
    errors.push(
      'Listing title is required and must not exceed 150 characters.'
    );
  }

  if (!requiredText(request.listingType, 50)) {
    errors.push(
      'Listing type is required and must not exceed 50 characters.'
    );
  }

  if (!optionalText(request.description, 2000)) {
    errors.push(
      'Description must not exceed 2000 characters.'
    );
  }

  if (!optionalText(request.locationLabel, 200)) {
    errors.push(
      'Location must not exceed 200 characters.'
    );
  }

  if (
    request.currencyCode !== null &&
    request.currencyCode !== undefined &&
    (
      typeof request.currencyCode !== 'string' ||
      !/^[A-Z]{3}$/.test(request.currencyCode)
    )
  ) {
    errors.push(
      'Currency must contain three uppercase letters.'
    );
  }

  if (!validDraftPrice(request.priceMin)) {
    errors.push('Minimum price is invalid.');
  }

  if (!validDraftPrice(request.priceMax)) {
    errors.push('Maximum price is invalid.');
  }

  if (
    typeof request.priceMin === 'number' &&
    typeof request.priceMax === 'number' &&
    request.priceMin > request.priceMax
  ) {
    errors.push(
      'Minimum price must not exceed maximum price.'
    );
  }

  return errors;
}

// Only the approved backend request fields are transmitted.
// Ownership, status, version and administrator fields are excluded.
export function buildCreateListingBody(
  request: CreateProviderListingRequest
): CreateProviderListingRequest {

  return {
    categoryId: request.categoryId,
    listingType: request.listingType,
    title: request.title,
    description: request.description ?? null,
    locationLabel: request.locationLabel ?? null,
    priceMin: request.priceMin ?? null,
    priceMax: request.priceMax ?? null,
    currencyCode: request.currencyCode ?? null
  };
}
