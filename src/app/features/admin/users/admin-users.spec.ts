import { provideRouter } from '@angular/router';
import {
  TestBed,
  type ComponentFixture,
} from '@angular/core/testing';

import { signal, type WritableSignal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import {
  ROLES,
  type AuthState,
} from '../../../core/models/auth.models';

import { AdminUsers } from './admin-users';
import { AdminUsersService } from './admin-users.service';

import {
  DEFAULT_USER_QUERY,
  type AdminUserPage,
  type AdminUserSummary,
} from './admin-users.models';

describe('Admin user list component', () => {
  let session: WritableSignal<AuthState>;
  let fixture: ComponentFixture<AdminUsers>;
  let requests: Subject<AdminUserPage>[];

  const getUsers = vi.fn();

  const user: AdminUserSummary = {
    userId: '00000000-0000-4000-8000-000000000001',
    fullName: 'Test Traveler',
    role: 'Traveler',
    isActive: true,
    createdAt: '2026-11-24T08:00:00Z',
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

    getUsers.mockReset();
    getUsers.mockImplementation(() => {
      const request = new Subject<AdminUserPage>();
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
          provide: AdminUsersService,
          useValue: { getUsers },
        },
      ],
    });
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  async function start(): Promise<void> {
    fixture = TestBed.createComponent(AdminUsers);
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

    expect(getUsers).toHaveBeenCalledOnce();
    expect(getUsers).toHaveBeenCalledWith(DEFAULT_USER_QUERY);
  });

  it('shows the loading state without fake records', async () => {
    await start();

    expect(element().querySelector('sm-loading-indicator'))
      .not.toBeNull();

    expect(element().querySelector('tbody')).toBeNull();
  });

  it('renders returned user details and active status', async () => {
    await start();
    respond();

    expect(element().querySelector('tbody')?.textContent)
      .toContain('Test Traveler');

    expect(element().querySelector('sm-status-badge')?.textContent)
      .toContain('Active');
  });

  it('renders a genuine empty result', async () => {
    await start();
    respond([]);

    expect(element().textContent).toContain('No users found');
    expect(element().textContent).toContain('0 matching users');
  });

  it('does not request records for anonymous users', async () => {
    session.set({ status: 'anonymous' });

    await start();

    expect(getUsers).not.toHaveBeenCalled();
    expect(element().textContent)
      .toContain('User records unavailable');
  });

  it('clears records after logout', async () => {
    await start();
    respond();

    session.set({ status: 'anonymous' });
    fixture.detectChanges();

    expect(element().textContent).not.toContain('Test Traveler');
    expect(element().textContent)
      .toContain('User records unavailable');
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

    input.value = 'Test Traveler';
    input.dispatchEvent(new Event('input', { bubbles: true }));

    const form = element().querySelector('form')!;

    form.dispatchEvent(new Event('submit', {
      bubbles: true,
      cancelable: true,
    }));

    fixture.detectChanges();

    expect(getUsers).toHaveBeenLastCalledWith({
      ...DEFAULT_USER_QUERY,
      search: 'Test Traveler',
      role: undefined,
      isActive: undefined,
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

    expect(getUsers).toHaveBeenLastCalledWith(DEFAULT_USER_QUERY);
  });

  it('does not expose unsupported account mutation actions', async () => {
    await start();
    respond();

    expect(element().querySelector('tbody button')).toBeNull();
  });
});