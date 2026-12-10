import { AuthService } from '../../core/services/auth.service';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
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
    expect(el.querySelector('h1')?.textContent).toBe('Dashboard');
  });

  it('exposes a named navigation landmark and current dashboard link', async () => {
    const el = await setup();
    const nav = el.querySelector('nav');
    expect(nav?.getAttribute('aria-label')).toBe('Administration navigation');
    expect(nav?.querySelector('a')?.getAttribute('aria-current')).toBe('page');
  });

  it('does not expose unfinished sections as clickable links', async () => {
    const el = await setup();
    expect(el.querySelectorAll('nav a')).toHaveLength(10);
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
});
