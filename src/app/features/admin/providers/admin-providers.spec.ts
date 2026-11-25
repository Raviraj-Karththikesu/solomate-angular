import { provideRouter } from '@angular/router';
import {
  TestBed,
  type ComponentFixture,
} from '@angular/core/testing';

import { signal, type WritableSignal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject } from 'rxjs';
import { By } from '@angular/platform-browser';
import { Pagination } from '../../../shared/components/pagination/pagination';

import { AuthService } from '../../../core/services/auth.service';
import {
  ROLES,
  type AuthState,
} from '../../../core/models/auth.models';

import { AdminProviders } from './admin-providers';
import { AdminProvidersService } from './admin-providers.service';

import {
  DEFAULT_PROVIDER_QUERY,
  type AdminProviderPage,
  type AdminProvider,
} from './admin-providers.models';

describe('Admin provider list component', () => {
  let session: WritableSignal<AuthState>;
  let fixture: ComponentFixture<AdminProviders>;
  let requests: Subject<AdminProviderPage>[];

  const getProviders = vi.fn();

  const user: AdminProvider = {
    providerId: '00000000-0000-4000-8000-000000000001',
    businessName: 'Test Business',
    status: 'PendingReview',
    version: 'AAAAAAAAAAE=',
    updatedAt: '2026-11-24T08:00:00Z',
  };

  beforeEach(() => {
    session = signal<AuthState>({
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

    requests = [];

    getProviders.mockReset();
    getProviders.mockImplementation(() => {
      const request = new Subject<AdminProviderPage>();
      requests.push(request);
      return request;
    });

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            state: session.asReadonly(),
            currentState: () => session(),
          },
        },
        {
          provide: AdminProvidersService,
          useValue: { getProviders },
        },
      ],
    });
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  async function start(): Promise<void> {
    fixture = TestBed.createComponent(AdminProviders);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function respond(items = [user], totalCount = items.length): void {
    const request = requests[requests.length - 1];

    request.next({
      items,
      totalCount,
      page: 1,
      pageSize: 20,
    });

    request.complete();
    fixture.detectChanges();
  }

  it('loads the first page using supported default filters', async () => {
    await start();

    expect(getProviders).toHaveBeenCalledOnce();
    expect(getProviders).toHaveBeenCalledWith(DEFAULT_PROVIDER_QUERY);
  });

  it('shows the loading state without fake records', async () => {
    await start();

    expect(element().querySelector('sm-loading-indicator'))
      .not.toBeNull();

    expect(element().querySelector('tbody')).toBeNull();
  });

  it('renders returned provider details and pending status', async () => {
    await start();
    respond();

    expect(element().querySelector('tbody')?.textContent)
      .toContain('Test Business');

    expect(element().querySelector('sm-status-badge')?.textContent)
      .toContain('Pending review');
  });

  it('renders a genuine empty result', async () => {
    await start();
    respond([]);

    expect(element().textContent).toContain('No providers found');
    expect(element().textContent).toContain('0 matching providers');
  });

  it('does not request records for anonymous users', async () => {
    session.set({ status: 'anonymous' });

    await start();

    expect(getProviders).not.toHaveBeenCalled();
    expect(element().textContent)
      .toContain('Provider records unavailable');
  });

  it('clears records after logout', async () => {
    await start();
    respond();

    session.set({ status: 'anonymous' });
    fixture.detectChanges();

    expect(element().textContent).not.toContain('Test Business');
    expect(element().textContent)
      .toContain('Provider records unavailable');
  });

  it('cancels pending requests after session clearing', async () => {
    await start();

    const pending = requests[0];

    session.set({ status: 'anonymous' });
    fixture.detectChanges();

    expect(pending.observed).toBe(false);
  });

  it('cancels pending requests on destruction', async () => {
    await start();

    const pending = requests[0];

    fixture.destroy();

    expect(pending.observed).toBe(false);
  });

  it('sanitizes server errors', async () => {
    await start();

    requests[0].error(new HttpErrorResponse({
      status: 503,
      error: { title: 'private database error' },
    }));

    fixture.detectChanges();

    expect(element().textContent)
      .toContain('The service is temporarily unavailable.');

    expect(element().textContent)
      .not.toContain('private database error');
  });

  it.each([401, 403])(
    'does not offer API retry after HTTP %s',
    async status => {
      await start();

      requests[0].error(new HttpErrorResponse({ status }));
      fixture.detectChanges();

      expect(element().querySelector('sm-error-state button'))
        .toBeNull();
    },
  );

  it('applies search and resets the requested page', async () => {
    await start();

    const input = element().querySelector<HTMLInputElement>(
      'input[name="search"]',
    )!;

    input.value = 'Test Business';
    input.dispatchEvent(new Event('input', { bubbles: true }));

    const form = element().querySelector('form')!;

    form.dispatchEvent(new Event('submit', {
      bubbles: true,
      cancelable: true,
    }));

    fixture.detectChanges();

    expect(getProviders).toHaveBeenLastCalledWith({
      ...DEFAULT_PROVIDER_QUERY,
      search: 'Test Business',
      status: undefined,
    });
  });

  it('resets filters to the default query', async () => {
    await start();

    const reset = Array.from(
      element().querySelectorAll('button'),
    ).find(button => button.textContent?.trim() === 'Reset');

    expect(reset).toBeDefined();

    reset!.click();
    fixture.detectChanges();

    expect(getProviders).toHaveBeenLastCalledWith(DEFAULT_PROVIDER_QUERY);
  });

  it('does not expose unsupported account mutation actions', async () => {
    await start();
    respond();

    expect(element().querySelector('tbody button')).toBeNull();
  });

  it('applies status and sort filters', async () => {
    await start();
    for (const [name, value] of [['providerStatus', 'Rejected'], ['sort', 'oldest']]) {
      const select = element().querySelector<HTMLSelectElement>(`select[name="${name}"]`)!;
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    element().querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(getProviders).toHaveBeenLastCalledWith({ ...DEFAULT_PROVIDER_QUERY, search: undefined, status: 'Rejected', sort: 'oldest' });
  });
  it('requests the selected server page', async () => {
    await start();
    respond([user], 41);
    fixture.debugElement.query(By.directive(Pagination)).componentInstance.pageChange.emit(2);
    expect(getProviders).toHaveBeenLastCalledWith({ ...DEFAULT_PROVIDER_QUERY, page: 2 });
  });
  it('resets page when page size changes', async () => {
    await start();
    respond([user], 41);
    fixture.debugElement.query(By.directive(Pagination)).componentInstance.pageSizeChange.emit(50);
    expect(getProviders).toHaveBeenLastCalledWith({ ...DEFAULT_PROVIDER_QUERY, pageSize: 50 });
  });
});