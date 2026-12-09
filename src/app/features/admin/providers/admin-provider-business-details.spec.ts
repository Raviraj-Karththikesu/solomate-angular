import { describe, expect, it } from 'vitest';
import { parseProvider } from './admin-providers.models';

const base = {
  providerId: '00000000-0000-4000-8000-000000000001',
  businessName: 'Biz Check Cafe',
  status: 'PendingReview',
  updatedAt: '2026-12-09T16:16:20.9540714+00:00',
  version: 'AAAAAAABQFk=',
};

describe('admin provider business details', () => {

  it('keeps the details the provider entered', () => {
    expect(parseProvider({
      ...base,
      description: 'Rice and curry near the lake',
      categoryName: 'Food',
      locationLabel: null,
      contactEmail: 'cafe@example.com',
      contactPhone: '0812 345678',
    })).toEqual({
      ...base,
      description: 'Rice and curry near the lake',
      categoryName: 'Food',
      contactEmail: 'cafe@example.com',
      contactPhone: '0812 345678',
    });
  });

  it('works with an older server that sends no details', () => {
    expect(parseProvider(base)).toEqual(base);
  });

  it('ignores details that are not text', () => {
    expect(parseProvider({ ...base, contactEmail: 42, categoryName: '  ' })).toEqual(base);
  });

});
