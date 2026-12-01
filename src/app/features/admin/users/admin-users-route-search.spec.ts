import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AdminUserSearch } from './admin-user-search';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../core/services/auth.service';
import {
  ROLES,
  type AuthState,
} from '../../../core/models/auth.models';

import { AdminUsers } from './admin-users';
import { AdminUsersService } from './admin-users.service';
import {
  DEFAULT_USER_QUERY,
  type AdminUserQuery,
} from './admin-users.models';

describe('Admin users route search', () => {
  const session = signal<AuthState>({
    status: 'anonymous',
  });

  const getUsers = vi.fn();

  beforeEach(() => {
    session.set({
      status: 'authenticated',
      user: {
        userId: '00000000-0000-4000-8000-000000000002',
        fullName: 'Test Administrator',
        email: 'admin@example.invalid',
        role: ROLES.administrator,
        isEmailVerified: true,
      },
      accessTokenExpiresAt: Date.now() + 60000,
      refreshTokenExpiresAt: Date.now() + 120000,
    });

    getUsers.mockReset();

    getUsers.mockImplementation((query: AdminUserQuery) =>
      of({
        items: [],
        totalCount: 0,
        page: query.page,
        pageSize: query.pageSize,
      }),
    );

    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'admin/users',
            component: AdminUsers,
          },
        ]),
        {
          provide: AuthService,
          useValue: {
            state: session.asReadonly(),
            currentState: () => session(),
          },
        },
        {
          provide: AdminUsersService,
          useValue: { getUsers },
        },
      ],
    });
  });

  async function open(url: string) {
    const harness = await RouterTestingHarness.create(url);

    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();

    return harness;
  }

  function expectSearch(search: string) {
    expect(getUsers).toHaveBeenLastCalledWith({
      ...DEFAULT_USER_QUERY,
      search,
    });
  }

  it('GS-U01: loads defaults without search', async () => {
    await open('/admin/users');
    expect(getUsers).toHaveBeenCalledOnce();
    expect(getUsers).toHaveBeenLastCalledWith(DEFAULT_USER_QUERY);
  });

  it.each(['Test%20Traveler', 'test%40example.invalid',
    '00000000-0000-4000-8000-000000000001', 'First&search=Second', '%20%20'])
    ('ignores legacy URL value %s and removes it', async value => {
      const harness = await open('/admin/users?view=list&search=' + value);
      const router = TestBed.inject(Router);
      await vi.waitFor(() => {
        harness.detectChanges();
        expect(router.parseUrl(router.url).queryParamMap.has('search')).toBe(false);
      });
      expect(router.parseUrl(router.url).queryParamMap.get('view')).toBe('list');
      expect(getUsers).toHaveBeenCalledOnce();
      expect(getUsers).toHaveBeenLastCalledWith(DEFAULT_USER_QUERY);
    });

  it('uses in-memory handoff, including special characters', async () => {
    const harness = await open('/admin/users');
    TestBed.inject(AdminUserSearch).publish('  A+B & C#1  ', session());
    harness.detectChanges();
    expectSearch('A+B & C#1');
    expect(TestBed.inject(Router).url).toBe('/admin/users');
    expect(getUsers).toHaveBeenCalledTimes(2);
  });

  it('ignores overlength and empty handoffs', async () => {
    await open('/admin/users');
    const bus = TestBed.inject(AdminUserSearch);
    bus.publish('X'.repeat(81), session());
    bus.publish('  ', session());
    expect(getUsers).toHaveBeenCalledOnce();
  });

  it('discards handoffs from a superseded session', async () => {
    const harness = await open('/admin/users');
    const old = session();
    if (old.status !== 'authenticated') throw new Error('Missing session');
    session.set({ ...old, user: { ...old.user, userId: '00000000-0000-4000-8000-000000000003' } });
    TestBed.inject(AdminUserSearch).publish('Old private value', old);
    harness.detectChanges();
    expect(getUsers).toHaveBeenLastCalledWith(DEFAULT_USER_QUERY);
    expect(getUsers.mock.calls.some(([q]) => q.search === 'Old private value')).toBe(false);
  });

  it('does not replay an event published before the list opens', async () => {
    TestBed.inject(AdminUserSearch).publish('Discarded value', session());
    await open('/admin/users');
    expect(getUsers).toHaveBeenCalledOnce();
    expect(getUsers).toHaveBeenLastCalledWith(DEFAULT_USER_QUERY);
  });

  it('prevents anonymous requests', async () => {
    session.set({ status: 'anonymous' });
    await open('/admin/users');
    TestBed.inject(AdminUserSearch).publish('Traveler', session());
    expect(getUsers).not.toHaveBeenCalled();
  });

  it('prevents provider requests', async () => {
    const current = session();
    if (current.status !== 'authenticated') throw new Error('Missing session');
    session.set({ ...current, user: { ...current.user, role: ROLES.provider } });
    await open('/admin/users');
    TestBed.inject(AdminUserSearch).publish('Traveler', session());
    expect(getUsers).not.toHaveBeenCalled();
  });
});
