import { describe, expect, it } from 'vitest';
import {
  asUtcTimestamp,
  canReactivateTraveler,
  canSuspendTraveler,
  createReactivationRequest,
  type AdminUserDetail,
} from './admin-users.models';

const admin = '00000000-0000-4000-8000-0000000000aa';
const suspended: AdminUserDetail = {
  userId: '00000000-0000-4000-8000-000000000001',
  fullName: 'Team Traveler',
  role: 'Traveler',
  isActive: false,
  createdAt: '2026-12-08T23:37:00Z',
  isEmailVerified: true,
  updatedAt: '2026-12-09T17:55:10Z',
  version: 'AAAAAAAAB9E=',
};

describe('traveler reactivation', () => {

  it('offers reactivation only for suspended travelers', () => {
    expect(canReactivateTraveler(suspended, admin)).toBe(true);
    expect(canSuspendTraveler(suspended, admin)).toBe(false);
    expect(canReactivateTraveler({ ...suspended, isActive: true }, admin)).toBe(false);
    expect(canReactivateTraveler({ ...suspended, role: 'ServiceProvider' }, admin)).toBe(true);
    expect(canReactivateTraveler({ ...suspended, role: 'SystemAdministrator' }, admin)).toBe(false);
    expect(canReactivateTraveler(suspended, suspended.userId)).toBe(false);
  });

  it('builds the request the server expects', () => {
    expect(createReactivationRequest(suspended, admin, '  Appeal accepted  ')).toEqual({
      targetStatus: 'Active',
      reason: 'Appeal accepted',
      expectedVersion: suspended.version,
    });
    expect(() => createReactivationRequest(suspended, admin, '   ')).toThrow();
    expect(() => createReactivationRequest({ ...suspended, isActive: true }, admin, 'x')).toThrow();
  });

});

describe('user times', () => {

  it('reads times without a zone as UTC', () => {
    expect(asUtcTimestamp('2026-12-09T17:55:10.4594065')).toBe('2026-12-09T17:55:10.4594065Z');
    expect(new Date(asUtcTimestamp('2026-12-09T17:55:10')).getUTCHours()).toBe(17);
  });

  it('keeps times that already have a zone', () => {
    expect(asUtcTimestamp('2026-12-09T17:55:10Z')).toBe('2026-12-09T17:55:10Z');
    expect(asUtcTimestamp('2026-12-09T23:25:10+05:30')).toBe('2026-12-09T23:25:10+05:30');
  });

});
