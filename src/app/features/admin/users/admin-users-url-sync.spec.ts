import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';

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

describe('Admin user search privacy', () => {
  const getUsers = vi.fn();

  async function setup(url = '/admin/users') {
    const session = signal<AuthState>({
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

    const harness = await RouterTestingHarness.create(url);
    const router = TestBed.inject(Router);

    async function settle() {
      harness.detectChanges();
      await harness.fixture.whenStable();
      harness.detectChanges();
      await harness.fixture.whenStable();
    }

    await settle();

    const element = harness.routeNativeElement!;

    function setField(name: string, value: string) {
      const field = element.querySelector<
        HTMLInputElement | HTMLSelectElement
      >(`[name="${name}"]`)!;

      field.value = value;

      field.dispatchEvent(
        new Event(
          field.tagName === 'SELECT' ? 'change' : 'input',
          { bubbles: true },
        ),
      );
    }

    async function apply() {
      element.querySelector('form')!.dispatchEvent(
        new Event('submit', {
          bubbles: true,
          cancelable: true,
        }),
      );

      await settle();
    }

    async function reset() {
      const button = Array.from(
        element.querySelectorAll('button'),
      ).find(button => button.textContent?.trim() === 'Reset');

      expect(button).toBeDefined();
      button!.click();

      await settle();
    }

    function searchParam() {
      return router.parseUrl(router.url).queryParamMap.get('search');
    }

    return {
      router,
      element,
      session,
      setField,
      apply,
      reset,
      settle,
      searchParam,
    };
  }

  it('URL-01: does not write the applied search to the URL', async () => {
    const ctx = await setup();

    ctx.setField('search', 'Test Traveler');
    await ctx.apply();

    expect(ctx.searchParam()).toBeNull();
    expect(getUsers).toHaveBeenLastCalledWith(
      expect.objectContaining({
        search: 'Test Traveler',
        page: 1,
      }),
    );
  });

  it('URL-02: trims search without writing it to the URL', async () => {
    const ctx = await setup();

    ctx.setField('search', '  Test Traveler  ');
    await ctx.apply();

    expect(ctx.searchParam()).toBeNull();
    expect(getUsers).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'Test Traveler' }));
  });

  it('URL-03: removes the search parameter on reset', async () => {
    const ctx = await setup();
    ctx.setField('search', 'Test Traveler');
    await ctx.apply();

    await ctx.reset();

    expect(ctx.searchParam()).toBeNull();
    expect(getUsers).toHaveBeenLastCalledWith(
      DEFAULT_USER_QUERY,
    );
  });

  it('URL-04: removes search when whitespace is applied', async () => {
    const ctx = await setup();
    ctx.setField('search', 'Test Traveler');
    await ctx.apply();

    ctx.setField('search', '   ');
    await ctx.apply();

    expect(ctx.searchParam()).toBeNull();
    expect(getUsers).toHaveBeenLastCalledWith(
      expect.objectContaining({
        search: undefined,
        page: 1,
      }),
    );
  });

  it('URL-05: preserves role status and sort during search', async () => {
    const ctx = await setup();

    ctx.setField('search', 'Test Traveler');
    ctx.setField('role', 'Traveler');
    ctx.setField('accountStatus', 'active');
    ctx.setField('sort', 'oldest');

    await ctx.apply();

    expect(ctx.searchParam()).toBeNull();

    expect(getUsers).toHaveBeenLastCalledWith(
      expect.objectContaining({
        search: 'Test Traveler',
        role: 'Traveler',
        isActive: true,
        sort: 'oldest',
        page: 1,
      }),
    );

    expect(
      ctx.element.querySelector<HTMLSelectElement>(
        '[name="role"]',
      )?.value,
    ).toBe('Traveler');

    expect(
      ctx.element.querySelector<HTMLSelectElement>(
        '[name="accountStatus"]',
      )?.value,
    ).toBe('active');

    expect(
      ctx.element.querySelector<HTMLSelectElement>(
        '[name="sort"]',
      )?.value,
    ).toBe('oldest');
  });

  it('URL-06: avoids duplicate API loads after Apply', async () => {
    const ctx = await setup();

    expect(getUsers).toHaveBeenCalledTimes(1);

    ctx.setField('search', 'Test Traveler');
    await ctx.apply();

    expect(ctx.searchParam()).toBeNull();
    expect(getUsers).toHaveBeenCalledTimes(2);
  });

  it('URL-07: preserves unrelated URL parameters', async () => {
    const ctx = await setup(
      '/admin/users?view=list',
    );

    ctx.setField('search', 'Test Traveler');
    await ctx.apply();

    expect(
      ctx.router.parseUrl(ctx.router.url)
        .queryParamMap.get('view'),
    ).toBe('list');

    await ctx.reset();

    expect(ctx.searchParam()).toBeNull();

    expect(
      ctx.router.parseUrl(ctx.router.url)
        .queryParamMap.get('view'),
    ).toBe('list');
  });

  it('URL-08: preserves special characters without writing them to the URL', async () => {
    const ctx = await setup();

    const search = 'Test & Traveler + Example #1';

    ctx.setField('search', search);
    await ctx.apply();

    expect(ctx.searchParam()).toBeNull();

    expect(getUsers).toHaveBeenLastCalledWith(
      expect.objectContaining({ search }),
    );
  });

  it('rejects overlength search without a request', async () => {
    const ctx = await setup();
    ctx.setField('search', 'X'.repeat(81));
    await ctx.apply();
    expect(getUsers).toHaveBeenCalledOnce();
    expect(ctx.searchParam()).toBeNull();
    expect(ctx.element.textContent).toContain('Enter no more than 80 characters.');
  });

  it('clears the applied search after a session change', async () => {
    const ctx = await setup();
    ctx.setField('search', 'Private value');
    await ctx.apply();
    const current = ctx.session();
    if (current.status !== 'authenticated') throw new Error('Missing session');
    ctx.session.set({ ...current, user: { ...current.user, userId: '00000000-0000-4000-8000-000000000003' } });
    await ctx.settle();
    expect(getUsers).toHaveBeenLastCalledWith(DEFAULT_USER_QUERY);
    expect(ctx.element.querySelector<HTMLInputElement>('input[name="search"]')?.value).toBe('');
    expect(ctx.searchParam()).toBeNull();
  });
});
