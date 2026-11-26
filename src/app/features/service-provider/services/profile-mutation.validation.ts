import type {
  CreateProviderProfileRequest,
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

  return errors;

}

export function buildCreateProfileBody(
  request: CreateProviderProfileRequest
): CreateProviderProfileRequest {

  return {

    businessName: request.businessName,

    ...(request.description !== undefined
      ? { description: request.description }
      : {})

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
    request.description === undefined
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
      : {})

  };

}
