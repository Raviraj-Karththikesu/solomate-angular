import type {
  CreateProviderProfileRequest,
  ProviderBusinessDetails,
  UpdateProviderProfileRequest
} from '../models/provider-profile.model';

import {
  validUpdateVersion
} from './listing-update.validation';

function validText(
  value: unknown,
  maximum: number
): value is string {

  return typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= maximum;

}

const GUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Same rules as the API: optional, trimmed, blank clears. */
export function validateBusinessDetails(
  details: ProviderBusinessDetails
): string[] {

  const errors: string[] = [];

  if (
    details.categoryId !== undefined &&
    details.categoryId !== null &&
    (!GUID.test(details.categoryId) ||
      details.categoryId === '00000000-0000-0000-0000-000000000000')
  ) {
    errors.push('Choose a business category from the list.');
  }

  const location = details.locationLabel?.trim() ?? '';
  if (location.length > 200) {
    errors.push('Location must not exceed 200 characters.');
  }

  const email = details.contactEmail?.trim() ?? '';
  if (email && (email.length > 256 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    errors.push('Enter a valid business contact email.');
  }

  const phone = details.contactPhone?.trim() ?? '';
  if (phone) {
    const digits = phone.replace(/[^0-9]/g, '').length;
    if (!/^\+?[0-9 ()-]{7,30}$/.test(phone) || digits < 7 || digits > 15) {
      errors.push('Enter a contact phone with 7 to 15 digits (a leading + is allowed).');
    }
  }

  return errors;

}

function detailsBody(details: ProviderBusinessDetails): ProviderBusinessDetails {

  return {
    ...(details.categoryId !== undefined ? { categoryId: details.categoryId } : {}),
    ...(details.locationLabel !== undefined ? { locationLabel: details.locationLabel } : {}),
    ...(details.contactEmail !== undefined ? { contactEmail: details.contactEmail } : {}),
    ...(details.contactPhone !== undefined ? { contactPhone: details.contactPhone } : {})
  };

}

function hasDetails(details: ProviderBusinessDetails): boolean {

  return details.categoryId !== undefined ||
    details.locationLabel !== undefined ||
    details.contactEmail !== undefined ||
    details.contactPhone !== undefined;

}

export function validateCreateProfile(
  request: CreateProviderProfileRequest
): readonly string[] {

  if (
    !request ||
    typeof request !== 'object' ||
    Array.isArray(request)
  ) {
    return ['Invalid profile creation request.'];
  }

  const errors: string[] = [];

  if (!validText(request.businessName, 150)) {

    errors.push(
      'Business name is required and must not exceed 150 characters.'
    );

  }

  if (
    request.description !== undefined &&
    !validText(request.description, 2000)
  ) {

    errors.push(
      'Supply a valid description or omit the optional field.'
    );

  }

  errors.push(...validateBusinessDetails(request));

  return errors;

}

export function buildCreateProfileBody(
  request: CreateProviderProfileRequest
): CreateProviderProfileRequest {

  return {

    businessName: request.businessName,

    ...(request.description !== undefined
      ? { description: request.description }
      : {}),

    ...detailsBody(request)

  };

}

export function validateUpdateProfile(
  request: UpdateProviderProfileRequest
): readonly string[] {

  if (
    !request ||
    typeof request !== 'object' ||
    Array.isArray(request)
  ) {
    return ['Invalid profile update request.'];
  }

  const errors: string[] = [];

  if (!validUpdateVersion(request.expectedVersion)) {

    errors.push('Invalid expected record version.');

  }

  if (
    request.businessName === undefined &&
    request.description === undefined &&
    !hasDetails(request)
  ) {

    errors.push('No profile changes were supplied.');

  }

  if (
    request.businessName !== undefined &&
    !validText(request.businessName, 150)
  ) {

    errors.push('Business name is invalid.');

  }

  if (
    request.description !== undefined &&
    !validText(request.description, 2000)
  ) {

    errors.push(
      'Description is invalid or clearing is unavailable.'
    );

  }

  errors.push(...validateBusinessDetails(request));

  return errors;

}

export function buildUpdateProfileBody(
  request: UpdateProviderProfileRequest
): UpdateProviderProfileRequest {

  return {

    expectedVersion: request.expectedVersion,

    ...(request.businessName !== undefined
      ? { businessName: request.businessName }
      : {}),

    ...(request.description !== undefined
      ? { description: request.description }
      : {}),

    ...detailsBody(request)

  };

}
