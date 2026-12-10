import { describe, expect, it } from 'vitest';
import {
  buildCreateProfileBody,
  buildUpdateProfileBody,
  validateBusinessDetails,
  validateCreateProfile,
  validateUpdateProfile
} from './profile-mutation.validation';

const category = '67b335db-3946-470e-a2e0-f22c37a7e828';
const version = 'AAAAAAABQFU=';

describe('business details', () => {

  it('accepts complete, empty or partly filled details', () => {
    expect(validateBusinessDetails({})).toEqual([]);
    expect(validateBusinessDetails({
      categoryId: category,
      locationLabel: 'Kandy Lake Road',
      contactEmail: 'cafe@example.com',
      contactPhone: '+94 77 123 4567'
    })).toEqual([]);
    expect(validateBusinessDetails({ contactPhone: '0812 345678' })).toEqual([]);
    // Blank text clears a field.
    expect(validateBusinessDetails({ locationLabel: '  ', contactEmail: '' })).toEqual([]);
    expect(validateBusinessDetails({ categoryId: null })).toEqual([]);
  });

  it('rejects a bad category, email, phone or long location', () => {
    expect(validateBusinessDetails({ categoryId: 'food' })).toHaveLength(1);
    expect(validateBusinessDetails({
      categoryId: '00000000-0000-0000-0000-000000000000'
    })).toHaveLength(1);
    expect(validateBusinessDetails({ contactEmail: 'not-an-email' })).toHaveLength(1);
    expect(validateBusinessDetails({ contactPhone: '12' })).toHaveLength(1);
    expect(validateBusinessDetails({ contactPhone: 'call me' })).toHaveLength(1);
    expect(validateBusinessDetails({ contactPhone: '1234567890123456' })).toHaveLength(1);
    expect(validateBusinessDetails({ locationLabel: 'x'.repeat(201) })).toHaveLength(1);
  });

  it('creation checks and sends the details', () => {
    const request = {
      businessName: 'Biz Check Cafe',
      categoryId: category,
      contactEmail: 'cafe@example.com'
    };
    expect(validateCreateProfile(request)).toEqual([]);
    expect(buildCreateProfileBody(request)).toEqual(request);
    expect(validateCreateProfile({ ...request, contactEmail: 'bad' })).toHaveLength(1);
  });

  it('an update with only details counts as a change and can clear them', () => {
    const request = {
      expectedVersion: version,
      categoryId: null,
      locationLabel: ''
    };
    expect(validateUpdateProfile(request)).toEqual([]);
    expect(buildUpdateProfileBody(request)).toEqual(request);
    expect(validateUpdateProfile({ expectedVersion: version }))
      .toContain('No profile changes were supplied.');
  });

});
