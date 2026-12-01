import { AuthService } from '../../core/services/auth.service';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { adminRoutes } from '../../features/admin/admin.routes';

describe('Admin layout and feature routing (isolated)', () => {
  async function setup(path = '/admin') {
    // Test-only feature mount; production root guards are not modified.
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'admin', children: adminRoutes }]),
        {
          provide: AuthService,
          useValue: { currentState: () => ({ status: 'anonymous' }) },
        },
      ],
    });
    const harness = await RouterTestingHarness.create(path);
    return harness.routeNativeElement!;
  }

  it('renders the dashboard at the feature entry', async () => {
    const el = await setup();
    expect(el.querySelector('h1')?.textContent).toBe('Admin Dashboard');
  });

  it('exposes a named navigation landmark and current dashboard link', async () => {
    const el = await setup();
    const nav = el.querySelector('nav');
    expect(nav?.getAttribute('aria-label')).toBe('Administration navigation');
    expect(nav?.querySelector('a')?.getAttribute('aria-current')).toBe('page');
  });

  it('does not expose unfinished sections as clickable links', async () => {
    const el = await setup();
    expect(el.querySelectorAll('#admin-mobile-navigation a')).toHaveLength(6);
    expect(el.querySelectorAll('.pending-list li')).toHaveLength(0);
  });

  it('shows unavailable data without fabricated statistics or actions', async () => {
    const el = await setup();
    expect(el.querySelector('sm-empty-state')?.textContent).toContain('Dashboard data unavailable');
    expect(el.querySelector('sm-empty-state button')).toBeNull();
  });

  it('provides a skip link target and main landmark', async () => {
    const el = await setup();
    expect(el.querySelector('.skip-link')?.getAttribute('href')).toBe('#admin-main');
    expect(el.querySelector('main#admin-main')?.getAttribute('tabindex')).toBe('-1');
  });

  it('restores the original SoloMate sidebar branding', async () => {
    const el = await setup();

    const brand = el.querySelector('.sidebar-brand-image');

    expect(brand?.getAttribute('src'))
      .toBe('/approved-sidebar-brand.png');

    expect(brand?.getAttribute('alt'))
      .toBe('SoloMate - System Administrator');

    expect(el.querySelector('.brand-mark')).toBeNull();
  });

  it('restores the original sidebar landscape', async () => {
    const el = await setup();

    const footer = el.querySelector('.sidebar-footer img');

    expect(footer?.getAttribute('src'))
      .toBe('/approved-sidebar-footer.png');

    expect(footer?.getAttribute('alt'))
      .toBe('Discover Sri Lanka with SoloMate');
  });

  it('preserves all six existing navigation destinations', async () => {
    const el = await setup();

    const links = Array.from(
      el.querySelectorAll('#admin-mobile-navigation a')
    );

    expect(links.map(link => link.getAttribute('href')))
      .toEqual([
        '/admin',
        '/admin/users',
        '/admin/providers',
        '/admin/reports',
        '/admin/categories',
        '/admin/audit',
      ]);
  });

  it('provides decorative icons for all navigation links', async () => {
    const el = await setup();

    expect(el.querySelectorAll(
      '#admin-mobile-navigation a svg[aria-hidden="true"]'
    )).toHaveLength(6);
  });

  it('uses the Audit History navigation label', async () => {
    const el = await setup();

    expect(el.querySelector(
      'a[href="/admin/audit"]'
    )?.textContent?.trim()).toBe('Audit History');
  });

  it('preserves mobile menu expansion and Escape handling', async () => {
    const el = await setup();

    const toggle = el.querySelector<HTMLButtonElement>(
      '.mobile-menu-toggle'
    );

    const nav = el.querySelector(
      '#admin-mobile-navigation'
    );

    expect(toggle?.getAttribute('aria-expanded')).toBe('false');

    toggle!.click();
    TestBed.tick();

    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(nav?.classList.contains('mobile-nav-open')).toBe(true);

    document.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
    }));

    TestBed.tick();

    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    expect(nav?.classList.contains('mobile-nav-open')).toBe(false);
  });

  it.each([
    ['/admin', 'Admin Dashboard'],
    ['/admin/dashboard', 'Admin Dashboard'],
    ['/admin/users', 'User Management'],
    ['/admin/providers', 'Service Provider Management'],
    ['/admin/reports', 'Report Management'],
    ['/admin/categories', 'Service Category Management'],
    ['/admin/categories/new', 'Create Service Category'],
    ['/admin/audit', 'Audit History'],
    ['/admin/reports?caseStatus=Open', 'Report Management'],
    ['/admin/users#results', 'User Management'],
  ])('renders breadcrumb for %s', async (path, label) => {
    const el = await setup(path);

    const current = el.querySelector('.breadcrumb-current');

    expect(current?.textContent?.trim()).toBe(label);
    expect(current?.getAttribute('aria-current')).toBe('page');
  });

  it('provides an accessible breadcrumb landmark', async () => {
    const el = await setup();

    const breadcrumb = el.querySelector('.admin-breadcrumb');

    expect(breadcrumb?.getAttribute('role')).toBe('navigation');
    expect(breadcrumb?.getAttribute('aria-label')).toBe('Breadcrumb');
  });

  it('links breadcrumb Home to the administration dashboard', async () => {
    const el = await setup();

    expect(el.querySelector('.breadcrumb-home')
      ?.getAttribute('href')).toBe('/admin');
  });

  it('updates the breadcrumb after navigation', async () => {
    const el = await setup();

    const router = TestBed.inject(Router);

    await router.navigateByUrl('/admin/reports');
    TestBed.tick();

    expect(el.querySelector('.breadcrumb-current')
      ?.textContent?.trim()).toBe('Report Management');

    await router.navigateByUrl('/admin/audit');
    TestBed.tick();

    expect(el.querySelector('.breadcrumb-current')
      ?.textContent?.trim()).toBe('Audit History');
  });

  it('does not expose an unimplemented profile action', async () => {
    const el = await setup();

    expect(el.querySelector('.header-identity')
      ?.textContent).toContain('Administrator');

    expect(el.querySelector(
      '.header-identity button:not(.account-toggle):not(.account-signout), .header-identity a'
    )).toBeNull();
  });


  it('NTF-01: renders accessible notification controls', async () => {
    const el = await setup();

    const toggle = el.querySelector<HTMLButtonElement>(
      '.notification-toggle',
    );

    expect(toggle?.getAttribute('aria-label'))
      .toBe('Notifications');

    expect(toggle?.getAttribute('aria-controls'))
      .toBe('admin-notification-panel');

    expect(toggle?.getAttribute('aria-expanded'))
      .toBe('false');

    expect(el.querySelector<HTMLElement>(
      '#admin-notification-panel',
    )?.hidden).toBe(true);
  });

  it('NTF-02: shows honest availability information', async () => {
    const el = await setup();

    const toggle = el.querySelector<HTMLButtonElement>(
      '.notification-toggle',
    )!;

    toggle.click();
    TestBed.tick();

    const panel = el.querySelector<HTMLElement>(
      '#admin-notification-panel',
    )!;

    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(panel.hidden).toBe(false);

    expect(panel.textContent)
      .toContain('Notifications unavailable');

    expect(panel.textContent)
      .toContain('Administrator notifications are not available yet.');

    expect(panel.querySelectorAll('a, button')).toHaveLength(0);
    expect(el.querySelector('.notification-badge')).toBeNull();
  });

  it('NTF-03: closes using the same toggle', async () => {
    const el = await setup();

    const toggle = el.querySelector<HTMLButtonElement>(
      '.notification-toggle',
    )!;

    toggle.click();
    TestBed.tick();

    toggle.click();
    TestBed.tick();

    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    expect(el.querySelector<HTMLElement>(
      '#admin-notification-panel',
    )?.hidden).toBe(true);
  });

  it('NTF-04: closes using Escape', async () => {
    const el = await setup();

    const toggle = el.querySelector<HTMLButtonElement>(
      '.notification-toggle',
    )!;

    toggle.click();
    TestBed.tick();

    document.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
    }));

    TestBed.tick();

    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    expect(el.querySelector<HTMLElement>(
      '#admin-notification-panel',
    )?.hidden).toBe(true);
  });

  it('NTF-05: closes after page navigation', async () => {
    const el = await setup();

    const toggle = el.querySelector<HTMLButtonElement>(
      '.notification-toggle',
    )!;

    toggle.click();
    TestBed.tick();

    const router = TestBed.inject(Router);

    await router.navigateByUrl('/admin/users');

    TestBed.tick();

    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    expect(el.querySelector<HTMLElement>(
      '#admin-notification-panel',
    )?.hidden).toBe(true);
  });



  it('ACC-01: renders an accessible account toggle', async () => {
    const el = await setup();

    const toggle = el.querySelector<HTMLButtonElement>(
      '.account-toggle',
    )!;

    expect(toggle.getAttribute('aria-label'))
      .toBe('Administrator account');

    expect(toggle.getAttribute('aria-controls'))
      .toBe('admin-account-panel');

    expect(toggle.getAttribute('aria-expanded'))
      .toBe('false');

    expect(el.querySelector<HTMLElement>(
      '#admin-account-panel',
    )?.hidden).toBe(true);
  });

  it('ACC-02: opens the account disclosure', async () => {
    const el = await setup();

    const toggle = el.querySelector<HTMLButtonElement>(
      '.account-toggle',
    )!;

    toggle.click();
    TestBed.tick();

    const panel = el.querySelector<HTMLElement>(
      '#admin-account-panel',
    )!;

    expect(panel.hidden).toBe(false);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    expect(panel.textContent)
      .toContain('System Administrator');

    expect(panel.querySelector('.account-signout')?.textContent)
      .toContain('Sign out');

    expect(panel.querySelectorAll('button')).toHaveLength(1);
    expect(panel.querySelectorAll('a')).toHaveLength(0);
  });

  it('ACC-03: closes using the account toggle', async () => {
    const el = await setup();

    const toggle = el.querySelector<HTMLButtonElement>(
      '.account-toggle',
    )!;

    toggle.click();
    TestBed.tick();

    toggle.click();
    TestBed.tick();

    expect(toggle.getAttribute('aria-expanded'))
      .toBe('false');
  });

  it('ACC-04: closes using Escape', async () => {
    const el = await setup();

    const toggle = el.querySelector<HTMLButtonElement>(
      '.account-toggle',
    )!;

    toggle.click();
    TestBed.tick();

    document.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
    }));

    TestBed.tick();

    expect(toggle.getAttribute('aria-expanded'))
      .toBe('false');

    expect(el.querySelector<HTMLElement>(
      '#admin-account-panel',
    )?.hidden).toBe(true);
  });

  it('ACC-05: keeps account and notifications mutually exclusive', async () => {
    const el = await setup();

    const account = el.querySelector<HTMLButtonElement>(
      '.account-toggle',
    )!;

    const notification = el.querySelector<HTMLButtonElement>(
      '.notification-toggle',
    )!;

    notification.click();
    TestBed.tick();

    account.click();
    TestBed.tick();

    expect(account.getAttribute('aria-expanded'))
      .toBe('true');

    expect(notification.getAttribute('aria-expanded'))
      .toBe('false');

    notification.click();
    TestBed.tick();

    expect(account.getAttribute('aria-expanded'))
      .toBe('false');

    expect(notification.getAttribute('aria-expanded'))
      .toBe('true');
  });

  it('ACC-06: closes account disclosure after navigation', async () => {
    const el = await setup();

    const toggle = el.querySelector<HTMLButtonElement>(
      '.account-toggle',
    )!;

    toggle.click();
    TestBed.tick();

    await TestBed.inject(Router)
      .navigateByUrl('/admin/reports');

    TestBed.tick();

    expect(toggle.getAttribute('aria-expanded'))
      .toBe('false');

    expect(el.querySelector<HTMLElement>(
      '#admin-account-panel',
    )?.hidden).toBe(true);
  });

  it('ACC-07: closes either disclosure after an outside click', async () => {
    const el = await setup();

    const account = el.querySelector<HTMLButtonElement>(
      '.account-toggle',
    )!;

    const notification = el.querySelector<HTMLButtonElement>(
      '.notification-toggle',
    )!;

    account.click();
    TestBed.tick();

    document.body.click();
    TestBed.tick();

    expect(account.getAttribute('aria-expanded'))
      .toBe('false');

    notification.click();
    TestBed.tick();

    document.body.click();
    TestBed.tick();

    expect(notification.getAttribute('aria-expanded'))
      .toBe('false');
  });



  it('SGO-01: renders a sign-out action', async () => {
    const el = await setup();

    const button = el.querySelector<HTMLButtonElement>(
      '.account-signout',
    );

    expect(button?.textContent).toContain('Sign out');
    expect(button?.type).toBe('button');
  });

  it('SGO-02: prepares the shared confirmation dialog', async () => {
    const el = await setup();

    const dialog = el.querySelector<HTMLDialogElement>(
      'sm-confirmation-dialog dialog',
    )!;

    expect(dialog.open).toBe(false);
    expect(dialog.querySelector('h2')?.textContent)
      .toContain('Sign out?');

    const buttons = Array.from(
      dialog.querySelectorAll('button'),
    );

    expect(buttons.map(button => button.textContent?.trim()))
      .toEqual(['Cancel', 'Sign out']);
  });

  it('SGO-03: prevents anonymous sign-out invocation', async () => {
    const el = await setup();

    el.querySelector<HTMLButtonElement>(
      '.account-toggle',
    )!.click();

    TestBed.tick();

    el.querySelector<HTMLButtonElement>(
      '.account-signout',
    )!.click();

    TestBed.tick();

    expect(el.querySelector<HTMLDialogElement>(
      'sm-confirmation-dialog dialog',
    )?.open).toBe(false);

    expect(el.querySelector('.signout-feedback')?.textContent)
      .toContain('Administrator access is required.');
  });

});
