import { Component, signal } from '@angular/core';
import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { AuthService } from '../../core/services/auth.service';
import {
  ROLES,
  type AuthState,
} from '../../core/models/auth.models';

import { AdminLayout } from './admin-layout';
import { AdminUsers } from '../../features/admin/users/admin-users';
import { AdminUsersService } from '../../features/admin/users/admin-users.service';
import { type AdminUserQuery } from '../../features/admin/users/admin-users.models';
import { of } from 'rxjs';

@Component({
  template: '<h1>Test destination</h1>',
})
class TestDestination {}

describe('Administration global search', () => {
  const reportId =
    '00000000-0000-4000-8000-000000000001';

  async function setup(
    role: 'admin' | 'provider' | 'traveler' | 'anonymous' = 'admin',
  ) {
    const session = signal<AuthState>(
      role === 'anonymous'
        ? { status: 'anonymous' }
        : {
            status: 'authenticated',
            user: {
              userId:
                '00000000-0000-4000-8000-000000000002',
              fullName: 'Test User',
              email: 'test@example.invalid',
              role:
                role === 'admin'
                  ? ROLES.administrator
                  : role === 'provider'
                    ? ROLES.provider
                    : (ROLES.traveler as unknown as Extract<AuthState, { status: 'authenticated' }>['user']['role']), // Deliberately invalid runtime role for rejection testing.
              isEmailVerified: true,
            },
            accessTokenExpiresAt: Date.now() + 60000,
            refreshTokenExpiresAt: Date.now() + 120000,
          },
    );

    const getUsers = vi.fn((query: AdminUserQuery) => of({
      items: [], totalCount: 0, page: query.page, pageSize: query.pageSize,
    }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'admin',
            component: AdminLayout,
            children: [
              {
                path: '',
                component: TestDestination,
              },
              {
                path: 'users',
                component: AdminUsers,
              },
              {
                path: 'reports',
                component: TestDestination,
              },
              {
                path: 'reports/:id',
                component: TestDestination,
              },
            ],
          },
        ]),
        { provide: AdminUsersService, useValue: { getUsers } },
        {
          provide: AuthService,
          useValue: {
            state: session.asReadonly(),
            currentState: () => session(),
          },
        },
      ],
    });

    const harness =
      await RouterTestingHarness.create('/admin');

    const router = TestBed.inject(Router);

    async function settle() {
      harness.detectChanges();
      await harness.fixture.whenStable();
      harness.detectChanges();
      await harness.fixture.whenStable();
    }

    await settle();

    const element = harness.routeNativeElement!;

    const form = element.querySelector<HTMLFormElement>(
      '.header-search',
    )!;

    const input = form.querySelector<HTMLInputElement>(
      'input[name="globalSearch"]',
    )!;

    const select = form.querySelector<HTMLSelectElement>(
      'select[name="searchScope"]',
    )!;

    const button = form.querySelector<HTMLButtonElement>(
      'button[type="submit"]',
    )!;

    function enter(value: string) {
      input.value = value;

      input.dispatchEvent(
        new Event('input', { bubbles: true }),
      );
    }

    function scope(value: 'users' | 'reports') {
      select.value = value;

      select.dispatchEvent(
        new Event('change', { bubbles: true }),
      );
    }

    function submit() {
      form.dispatchEvent(
        new Event('submit', {
          bubbles: true,
          cancelable: true,
        }),
      );
    }

    async function search(
      value: string,
      type: 'users' | 'reports' = 'users',
    ) {
      scope(type);
      enter(value);
      submit();
      await settle();
    }

    function param(name: string) {
      return router.parseUrl(router.url)
        .queryParamMap.get(name);
    }

    function error() {
      return element.querySelector(
        '#admin-search-error',
      )?.textContent?.trim();
    }

    return {
      harness,
      getUsers,
      router,
      session,
      element,
      form,
      input,
      select,
      button,
      enter,
      scope,
      submit,
      search,
      settle,
      param,
      error,
    };
  }

  it('GS-01: renders the named search landmark', async () => {
    const ctx = await setup();

    expect(ctx.form.getAttribute('role'))
      .toBe('search');

    expect(ctx.form.getAttribute('aria-label'))
      .toBe('Administration search');

    expect(ctx.input.placeholder)
      .toBe('Search users and reports...');

    expect(ctx.select.options.length).toBe(2);
    expect(ctx.button.type).toBe('submit');
  });

  it('GS-02: searches users by name', async () => {
    const ctx = await setup();

    await ctx.search('Test Traveler');

    expect(ctx.router.url).toContain('/admin/users');
    expect(ctx.param('search')).toBeNull();
    expect(ctx.getUsers).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'Test Traveler' }));
  });

  it('GS-03: searches users by email', async () => {
    const ctx = await setup();

    await ctx.search('traveler@example.invalid');

    expect(ctx.param('search')).toBeNull();
    expect(ctx.getUsers).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'traveler@example.invalid' }));
    expect(JSON.stringify(TestBed.inject(Location).getState())).not.toContain('traveler@example.invalid');
  });

  it('GS-04: searches users by identifier', async () => {
    const ctx = await setup();

    await ctx.search(reportId);

    expect(ctx.router.url).toContain('/admin/users');
    expect(ctx.param('search')).toBeNull();
    expect(ctx.getUsers).toHaveBeenLastCalledWith(expect.objectContaining({ search: reportId }));
  });

  it('GS-05: searches reports by exact category', async () => {
    const ctx = await setup();

    await ctx.search('TestCategory', 'reports');

    expect(ctx.router.url).toContain('/admin/reports');
    expect(ctx.param('category')).toBe('TestCategory');
  });

  it('GS-06: opens report details for a valid identifier', async () => {
    const ctx = await setup();

    await ctx.search(reportId, 'reports');

    expect(ctx.router.url)
      .toBe('/admin/reports/' + reportId);
  });

  it('GS-07: trims surrounding whitespace', async () => {
    const ctx = await setup();

    await ctx.search('  Test Traveler  ');

    expect(ctx.param('search')).toBeNull();
    expect(ctx.getUsers).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'Test Traveler' }));
  });

  it('GS-08: preserves encoded special characters', async () => {
    const ctx = await setup();

    await ctx.search('Test & Traveler + #1');

    expect(ctx.param('search')).toBeNull();
    expect(ctx.getUsers).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'Test & Traveler + #1' }));
  });

  it('GS-09: rejects empty input', async () => {
    const ctx = await setup();

    await ctx.search('');

    expect(ctx.router.url).toBe('/admin');
    expect(ctx.error()).toBe('Enter a search value.');
  });

  it('GS-10: rejects whitespace-only input', async () => {
    const ctx = await setup();

    await ctx.search('   ');

    expect(ctx.router.url).toBe('/admin');
    expect(ctx.error()).toBe('Enter a search value.');
  });

  it('GS-11: rejects input exceeding the selected limit', async () => {
    const ctx = await setup();

    await ctx.search('X'.repeat(81));

    expect(ctx.router.url).toBe('/admin');

    expect(ctx.error())
      .toBe('Enter no more than 80 characters.');
  });

  it('GS-12: clears input after successful navigation', async () => {
    const ctx = await setup();

    await ctx.search('Test Traveler');

    expect(ctx.input.value).toBe('');
    expect(ctx.error()).toBe('');
  });

  it('GS-13: updates search guidance when scope changes', async () => {
    const ctx = await setup();

    ctx.scope('reports');
    await ctx.settle();

    expect(ctx.element.querySelector(
      '#admin-search-help',
    )?.textContent).toContain(
      'Report ID or exact category',
    );

    ctx.scope('users');
    await ctx.settle();

    expect(ctx.element.querySelector(
      '#admin-search-help',
    )?.textContent).toContain(
      'Name, email or user ID',
    );
  });

  it('GS-14: clears validation when input changes', async () => {
    const ctx = await setup();

    await ctx.search('');

    expect(ctx.error()).toBe('Enter a search value.');

    ctx.enter('Test Traveler');
    await ctx.settle();

    expect(ctx.error()).toBe('');
  });

  it.each([
    'anonymous',
    'provider',
    'traveler',
  ] as const)(
    'GS-15-17: rejects unauthorized role %s',
    async role => {
      const ctx = await setup(role);

      await ctx.search('Test Traveler');

      expect(ctx.router.url).toBe('/admin');

      expect(ctx.error())
        .toBe('Administrator access is required.');
    },
  );

  it('GS-18: handles cancelled navigation', async () => {
    const ctx = await setup();

    vi.spyOn(ctx.router, 'navigate')
      .mockResolvedValue(false);

    await ctx.search('Test Traveler');

    expect(ctx.error())
      .toBe('Search navigation was not completed.');

    expect(ctx.input.value).toBe('Test Traveler');
    expect(ctx.button.disabled).toBe(false);
  });

  it('GS-19: handles navigation rejection', async () => {
    const ctx = await setup();

    vi.spyOn(ctx.router, 'navigate')
      .mockRejectedValue(new Error('Test failure'));

    await ctx.search('Test Traveler');

    expect(ctx.error()).toBe(
      'Search could not be completed. Please try again.',
    );

    expect(ctx.input.value).toBe('Test Traveler');
    expect(ctx.button.disabled).toBe(false);
  });

  it('GS-20: prevents duplicate pending submissions', async () => {
    const ctx = await setup();

    let finish!: (value: boolean) => void;

    const pending = new Promise<boolean>(resolve => {
      finish = resolve;
    });

    const navigate = vi.spyOn(
      ctx.router,
      'navigate',
    ).mockReturnValue(pending);

    ctx.enter('Test Traveler');
    ctx.submit();
    ctx.submit();

    expect(navigate).toHaveBeenCalledOnce();

    finish(true);

    await ctx.settle();

    expect(ctx.button.disabled).toBe(false);
    expect(ctx.input.value).toBe('');
  });

  it('repeats a search on the same list without another navigation', async () => {
    const ctx = await setup();
    await ctx.search('First traveler');
    const navigate = vi.spyOn(ctx.router, 'navigate');
    const count = ctx.getUsers.mock.calls.length;
    await ctx.search('Second traveler');
    expect(navigate).not.toHaveBeenCalled();
    expect(ctx.getUsers).toHaveBeenCalledTimes(count + 1);
    expect(ctx.getUsers).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'Second traveler' }));
    expect(ctx.router.url).toBe('/admin/users');
  });

  it('clears a header draft when the session changes', async () => {
    const ctx = await setup();
    ctx.enter('Private draft');
    ctx.session.set({ status: 'anonymous' });
    await ctx.settle();
    expect(ctx.input.value).toBe('');
  });

  it('does not deliver a pending search after a session change', async () => {
    const ctx = await setup();
    let finish!: (value: boolean) => void;
    vi.spyOn(ctx.router, 'navigate').mockReturnValue(new Promise(resolve => { finish = resolve; }));
    ctx.enter('Private pending value');
    ctx.submit();
    ctx.session.set({ status: 'anonymous' });
    finish(true);
    await ctx.settle();
    expect(ctx.getUsers).not.toHaveBeenCalled();
    expect(ctx.input.value).toBe('');
    expect(ctx.error()).toBe('');
  });

  it('does not replay a private search when the list is reopened', async () => {
    const ctx = await setup();
    await ctx.search('Private search');
    await ctx.router.navigateByUrl('/admin');
    await ctx.settle();
    await ctx.router.navigateByUrl('/admin/users');
    await ctx.settle();
    expect(ctx.getUsers).toHaveBeenLastCalledWith({ sort: 'newest', page: 1, pageSize: 20 });
    expect(ctx.element.querySelector<HTMLInputElement>('input[name="search"]')?.value).toBe('');
  });
});
