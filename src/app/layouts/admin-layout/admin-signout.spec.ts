import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import {
  ROLES,
  type AuthState,
} from '../../core/models/auth.models';

import { AuthService } from '../../core/services/auth.service';

import type {
  AuthResult,
} from '../../core/services/auth-transport';

import {
  authGuard,
  roleGuard,
} from '../../core/guards/auth.guards';

import { AdminLayout } from './admin-layout';

@Component({
  standalone: true,
  selector: 'sm-signout-test-destination',
  template: '<h1>Protected administration test page</h1>',
})
class TestDestination {}

@Component({
  standalone: true,
  selector: 'sm-signout-test-login',
  template: '<h1>Test login destination</h1>',
})
class TestLogin {}

@Component({
  standalone: true,
  selector: 'sm-signout-test-denied',
  template: '<h1>Access denied</h1>',
})
class TestDenied {}

describe('Administration sign-out behavior', () => {
  function adminSession(): AuthState {
    return {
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
    };
  }

  async function setup() {
    const session = signal<AuthState>(adminSession());

    const logout = vi.fn(
      async (): Promise<AuthResult<void>> => {
        session.set({ status: 'anonymous' });
        return { ok: true, value: undefined };
      },
    );

    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'login',
            component: TestLogin,
          },
          {
            path: 'access-denied',
            component: TestDenied,
          },
          {
            path: 'admin',
            component: AdminLayout,
            canMatch: [authGuard, roleGuard],
            data: { roles: [ROLES.administrator] },
            children: [
              {
                path: '',
                component: TestDestination,
              },
              {
                path: 'users',
                component: TestDestination,
              },
            ],
          },
        ]),
        {
          provide: AuthService,
          useValue: {
            state: session.asReadonly(),
            currentState: () => session(),
            logout,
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

    const dialog = element.querySelector<HTMLDialogElement>(
      'sm-confirmation-dialog dialog',
    )!;

    // jsdom does not implement the native modal top layer.
    // Real modal behavior is verified separately in the browser.
    Object.defineProperties(dialog, {
      showModal: {
        configurable: true,
        value: vi.fn(() => {
          dialog.open = true;
        }),
      },
      close: {
        configurable: true,
        value: vi.fn(() => {
          dialog.open = false;
        }),
      },
    });

    const account = element.querySelector<HTMLButtonElement>(
      '.account-toggle',
    )!;

    const signOut = element.querySelector<HTMLButtonElement>(
      '.account-signout',
    )!;

    const [cancel, confirm] =
      Array.from(dialog.querySelectorAll('button'));

    function openDialog() {
      account.click();
      TestBed.tick();

      signOut.click();
      TestBed.tick();
    }

    function feedback() {
      return element.querySelector(
        '.signout-feedback',
      )?.textContent?.trim();
    }

    return {
      harness,
      router,
      session,
      logout,
      element,
      dialog,
      account,
      signOut,
      cancel,
      confirm,
      openDialog,
      settle,
      feedback,
    };
  }

  it('SGT-01: opens confirmation without logging out', async () => {
    const ctx = await setup();

    ctx.openDialog();

    expect(ctx.dialog.open).toBe(true);
    expect(ctx.dialog.showModal).toHaveBeenCalledOnce();
    expect(ctx.logout).not.toHaveBeenCalled();

    expect(ctx.session().status)
      .toBe('authenticated');

    expect(ctx.account.getAttribute('aria-expanded'))
      .toBe('false');
  });

  it('SGT-02: Cancel preserves the administrator session', async () => {
    const ctx = await setup();

    ctx.openDialog();
    ctx.cancel.click();
    await ctx.settle();

    expect(ctx.dialog.open).toBe(false);
    expect(ctx.logout).not.toHaveBeenCalled();
    expect(ctx.router.url).toBe('/admin');

    expect(ctx.session().status)
      .toBe('authenticated');
  });

  it('SGT-03: Escape cancels without logout', async () => {
    const ctx = await setup();

    ctx.openDialog();

    ctx.dialog.dispatchEvent(
      new Event('cancel', {
        bubbles: true,
        cancelable: true,
      }),
    );

    await ctx.settle();

    expect(ctx.dialog.open).toBe(false);
    expect(ctx.logout).not.toHaveBeenCalled();

    expect(ctx.session().status)
      .toBe('authenticated');
  });

  it('SGT-04: confirms logout and redirects to login', async () => {
    const ctx = await setup();

    const navigate = vi.spyOn(
      ctx.router,
      'navigateByUrl',
    );

    ctx.openDialog();
    ctx.confirm.click();

    await ctx.settle();

    expect(ctx.logout).toHaveBeenCalledOnce();
    expect(ctx.session().status).toBe('anonymous');
    expect(ctx.router.url).toBe('/login');

    expect(navigate).toHaveBeenCalledWith(
      '/login',
      {
        replaceUrl: true,
        state: {
          signOutNotice: 'Sign-out completed.',
        },
      },
    );
  });

  it('SGT-05: distinguishes local logout from server confirmation', async () => {
    const ctx = await setup();

    ctx.logout.mockImplementationOnce(async () => {
      ctx.session.set({ status: 'anonymous' });

      return {
        ok: false,
        reason: 'dependency-unavailable',
      };
    });

    const navigate = vi.spyOn(
      ctx.router,
      'navigateByUrl',
    );

    ctx.openDialog();
    ctx.confirm.click();
    await ctx.settle();

    expect(ctx.session().status).toBe('anonymous');
    expect(ctx.router.url).toBe('/login');

    expect(navigate).toHaveBeenCalledWith(
      '/login',
      {
        replaceUrl: true,
        state: {
          signOutNotice:
            'Local session cleared. Server logout was not confirmed.',
        },
      },
    );
  });

  it('SGT-06: does not report success when the session remains', async () => {
    const ctx = await setup();

    ctx.logout.mockResolvedValueOnce({
      ok: false,
      reason: 'dependency-unavailable',
    });

    ctx.openDialog();
    ctx.confirm.click();
    await ctx.settle();

    expect(ctx.session().status)
      .toBe('authenticated');

    expect(ctx.router.url).toBe('/admin');

    expect(ctx.feedback()).toContain(
      'Sign-out was not completed. Please try again.',
    );

    expect(ctx.dialog.open).toBe(false);
  });

  it('SGT-07: handles a rejected logout without exposing raw errors', async () => {
    const ctx = await setup();

    ctx.logout.mockRejectedValueOnce(
      new Error('PRIVATE_TEST_ERROR'),
    );

    ctx.openDialog();
    ctx.confirm.click();
    await ctx.settle();

    expect(ctx.router.url).toBe('/admin');

    expect(ctx.feedback()).toContain(
      'Sign-out was not completed.',
    );

    expect(ctx.feedback()).not.toContain(
      'PRIVATE_TEST_ERROR',
    );
  });

  it('SGT-08: still redirects if the local session was cleared before a rejection', async () => {
    const ctx = await setup();

    ctx.logout.mockImplementationOnce(async () => {
      ctx.session.set({ status: 'anonymous' });
      throw new Error('Synthetic transport failure');
    });

    ctx.openDialog();
    ctx.confirm.click();
    await ctx.settle();

    expect(ctx.session().status).toBe('anonymous');
    expect(ctx.router.url).toBe('/login');
  });

  it('SGT-09: prevents duplicate pending logout requests', async () => {
    const ctx = await setup();

    let finish!: (result: AuthResult<void>) => void;

    const pending = new Promise<AuthResult<void>>(
      resolve => {
        finish = resolve;
      },
    );

    ctx.logout.mockReturnValueOnce(pending);

    ctx.openDialog();

    ctx.confirm.click();
    ctx.confirm.click();

    TestBed.tick();

    expect(ctx.logout).toHaveBeenCalledOnce();
    expect(ctx.confirm.disabled).toBe(true);
    expect(ctx.cancel.disabled).toBe(true);

    ctx.session.set({ status: 'anonymous' });

    finish({
      ok: true,
      value: undefined,
    });

    await ctx.settle();

    expect(ctx.router.url).toBe('/login');
  });

  it('SGT-10: revalidates authorization before confirmation', async () => {
    const ctx = await setup();

    ctx.openDialog();

    ctx.session.set({ status: 'anonymous' });

    ctx.confirm.click();
    await ctx.settle();

    expect(ctx.logout).not.toHaveBeenCalled();
    expect(ctx.dialog.open).toBe(false);

    expect(ctx.feedback()).toContain(
      'Administrator access is required.',
    );
  });

  it.each([
    'same administrator',
    'different administrator',
  ] as const)(
    'rejects stale sign-out confirmation for %s',
    async identity => {
      const ctx = await setup();

      ctx.openDialog();

      const current = ctx.session();

      if (current.status !== 'authenticated') {
        throw new Error('Expected authenticated test session.');
      }

      const replacement = {
        ...current,
        user: {
          ...current.user,
          userId: identity === 'same administrator'
            ? current.user.userId
            : '00000000-0000-4000-8000-000000000099',
        },
      };

      ctx.session.set(replacement);

      ctx.confirm.click();
      await ctx.settle();

      expect(ctx.logout).not.toHaveBeenCalled();
      expect(ctx.session()).toBe(replacement);
      expect(ctx.router.url).toBe('/admin');
      expect(ctx.dialog.open).toBe(false);

      expect(ctx.feedback()).toContain(
        'Your session changed. Please open sign-out again.',
      );

      // A fresh confirmation must still work.
      ctx.openDialog();
      ctx.confirm.click();

      await ctx.settle();

      expect(ctx.logout).toHaveBeenCalledOnce();
      expect(ctx.session().status).toBe('anonymous');
      expect(ctx.router.url).toBe('/login');
    },
  );

  it('SGT-11: handles cancelled login navigation', async () => {
    const ctx = await setup();

    vi.spyOn(
      ctx.router,
      'navigateByUrl',
    ).mockResolvedValueOnce(false);

    ctx.openDialog();
    ctx.confirm.click();
    await ctx.settle();

    expect(ctx.session().status).toBe('anonymous');

    expect(ctx.router.url).toBe('/admin');

    await vi.waitFor(() => {
      ctx.harness.detectChanges();

      const message = ctx.element.querySelector(
        '.signout-feedback-message',
      )?.textContent?.trim();

      expect(message).toContain(
        'Continue to sign-in.',
      );
    });

    expect(ctx.feedback()).toContain(
      'Continue to sign-in.',
    );

    expect(ctx.element.querySelector(
      '.signout-feedback a',
    )?.getAttribute('href')).toBe('/login');
  });

  it('SGT-12: rejects protected administration navigation after logout', async () => {
    const ctx = await setup();

    ctx.openDialog();
    ctx.confirm.click();
    await ctx.settle();

    expect(ctx.router.url).toBe('/login');

    await ctx.router.navigateByUrl('/admin/users');
    await ctx.settle();

    expect(ctx.router.url).toBe('/login');
    expect(ctx.session().status).toBe('anonymous');
    expect(ctx.logout).toHaveBeenCalledOnce();
  });
});