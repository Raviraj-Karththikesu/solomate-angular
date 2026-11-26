import type {
  UpdateProviderListingRequest
} from '../models/provider-listing.model';

import {
  validDraftPrice
} from './listing-create.validation';

export function validUpdateGuid(
  value: unknown
): value is string {

  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) &&
    value !== '00000000-0000-0000-0000-000000000000';

}

export function validUpdateVersion(
  value: unknown
): value is string {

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

const editableKeys = [
  'categoryId',
  'title',
  'description',
  'locationLabel',
  'priceMin',
  'priceMax',
  'currencyCode'
] as const;

function validText(
  value: unknown,
  maximum: number
): value is string {

  return typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= maximum;

}

export function validateUpdateListing(
  listingId: string,
  request: UpdateProviderListingRequest
): readonly string[] {

  const errors: string[] = [];

  if (!validUpdateGuid(listingId)) {
    errors.push('Invalid listing identifier.');
  }

  if (!request || typeof request !== 'object') {
    return [...errors, 'Invalid update request.'];
  }

  if (!validUpdateVersion(request.expectedVersion)) {
    errors.push('Invalid expected record version.');
  }

  if (!editableKeys.some(
    key => request[key] !== undefined
  )) {
    errors.push('No listing changes were supplied.');
  }

  if (
    request.categoryId !== undefined &&
    !validUpdateGuid(request.categoryId)
  ) {
    errors.push('Select a valid category.');
  }

  if (
    request.title !== undefined &&
    !validText(request.title, 150)
  ) {
    errors.push('Listing title is invalid.');
  }

  if (
    request.description !== undefined &&
    !validText(request.description, 2000)
  ) {
    errors.push('Description is invalid or clearing is unavailable.');
  }

  if (
    request.locationLabel !== undefined &&
    !validText(request.locationLabel, 200)
  ) {
    errors.push('Location is invalid or clearing is unavailable.');
  }

  if (
    request.currencyCode !== undefined &&
    (
      typeof request.currencyCode !== 'string' ||
      !/^[A-Z]{3}$/.test(request.currencyCode)
    )
  ) {
    errors.push('Enter a valid three-letter currency code.');
  }

  for (const key of ['priceMin', 'priceMax'] as const) {

    const value = request[key];

    if (
      value !== undefined &&
      (
        typeof value !== 'number' ||
        !validDraftPrice(value)
      )
    ) {
      errors.push(`${key} is invalid or clearing is unavailable.`);
    }

  }

  if (
    typeof request.priceMin === 'number' &&
    typeof request.priceMax === 'number' &&
    request.priceMin > request.priceMax
  ) {
    errors.push('Minimum price must not exceed maximum price.');
  }

  return errors;

}

// An omitted field remains unchanged.
// Never transmit unapproved fields or explicit null values.
export function buildUpdateListingBody(
  request: UpdateProviderListingRequest
): UpdateProviderListingRequest {

  return {

    expectedVersion: request.expectedVersion,

    ...(request.categoryId !== undefined
      ? { categoryId: request.categoryId }
      : {}),

    ...(request.title !== undefined
      ? { title: request.title }
      : {}),

    ...(request.description !== undefined
      ? { description: request.description }
      : {}),

    ...(request.locationLabel !== undefined
      ? { locationLabel: request.locationLabel }
      : {}),

    ...(request.priceMin !== undefined
      ? { priceMin: request.priceMin }
      : {}),

    ...(request.priceMax !== undefined
      ? { priceMax: request.priceMax }
      : {}),

    ...(request.currencyCode !== undefined
      ? { currencyCode: request.currencyCode }
      : {})

  };

}
