import { provideRouter } from '@angular/router';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { signal, type WritableSignal } from '@angular/core';
import { Subject } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import {
  ROLES,
  type AuthState,
} from '../../../core/models/auth.models';

import { AdminDashboard } from './admin-dashboard';
import { AdminDashboardService } from './admin-dashboard.service';
import type { DashboardSummary } from './admin-dashboard.models';

describe('AdminDashboard component behavior', () => {
  let session: WritableSignal<AuthState>;
  let fixture: ComponentFixture<AdminDashboard>;
  let requests: Subject<DashboardSummary>[];

  function administrator(): AuthState {
    return {
      status: 'authenticated',
      user: {
        userId: '00000000-0000-4000-8000-000000000001',
        fullName: 'Test Administrator',
        email: 'admin@example.invalid',
        role: ROLES.administrator,
        isEmailVerified: true,
      },
      accessTokenExpiresAt: Date.now() + 60000,
      refreshTokenExpiresAt: Date.now() + 120000,
    };
  }

  const getSummary = vi.fn();

  beforeEach(() => {
    session = signal<AuthState>(administrator());
    requests = [];

    getSummary.mockReset();
    getSummary.mockImplementation(() => {
      const request = new Subject<DashboardSummary>();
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
          provide: AdminDashboardService,
          useValue: { getSummary },
        },
      ],
    });
  });

  function start(): void {
    fixture = TestBed.createComponent(AdminDashboard);
    fixture.detectChanges();
  }

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function metric(): string | undefined {
    return element()
      .querySelector('.metric-value')
      ?.textContent?.trim();
  }

  function complete(totalUsers: number): void {
    const request = requests[requests.length - 1];
    request.next({ totalUsers, pendingProviders: 0, pendingListings: 0, openReports: 0, suspendedUsers: 0 });
    request.complete();
    fixture.detectChanges();
  }

  function clickButton(): void {
    const button = element().querySelector('button');

    expect(button).not.toBeNull();

    button!.click();
    fixture.detectChanges();
  }

  it('shows loading while the request is pending', () => {
    start();

    expect(element().querySelector('sm-loading-indicator'))
      .not.toBeNull();

    expect(metric()).toBeUndefined();
    expect(getSummary).toHaveBeenCalledTimes(1);
  });

  it('renders the returned user count', () => {
    start();
    complete(42);

    expect(metric()).toBe('42');
    expect(element().textContent).toContain('Total Users');
  });

  it('renders a genuine zero count', () => {
    start();
    complete(0);

    expect(metric()).toBe('0');
  });

  it('shows safe service errors without fabricated statistics', () => {
    start();

    requests[0].error(new HttpErrorResponse({
      status: 503,
      error: { title: 'private database details' },
    }));

    fixture.detectChanges();

    expect(element().textContent)
      .toContain('The service is temporarily unavailable.');

    expect(element().textContent).not.toContain('private database');
    expect(metric()).toBeUndefined();
  });

  it('refreshes only when requested by the user', () => {
    start();
    complete(42);

    clickButton();

    expect(getSummary).toHaveBeenCalledTimes(2);
    expect(metric()).toBeUndefined();

    complete(43);

    expect(metric()).toBe('43');
  });

  it('retries a recoverable HTTP error on user request', () => {
    start();

    requests[0].error(new HttpErrorResponse({ status: 503 }));
    fixture.detectChanges();

    clickButton();

    expect(getSummary).toHaveBeenCalledTimes(2);

    complete(5);

    expect(metric()).toBe('5');
  });

  it.each([401, 403])(
    'does not show retry for HTTP %s',
    (status) => {
      start();

      requests[0].error(new HttpErrorResponse({ status }));
      fixture.detectChanges();

      expect(element().querySelector('sm-error-state'))
        .not.toBeNull();

      expect(element().querySelector('button')).toBeNull();
      expect(metric()).toBeUndefined();
    },
  );

  it('does not request data for an anonymous session', () => {
    session.set({ status: 'anonymous' });

    start();

    expect(getSummary).not.toHaveBeenCalled();

    expect(element().textContent)
      .toContain('Dashboard data unavailable');
  });

  it('clears displayed data when the session is cleared', () => {
    start();
    complete(42);

    session.set({ status: 'anonymous' });
    fixture.detectChanges();

    expect(metric()).toBeUndefined();

    expect(element().textContent)
      .toContain('Dashboard data unavailable');
  });

  it('cancels an old request when the session is replaced', () => {
    start();

    const oldRequest = requests[0];

    session.set(administrator());
    fixture.detectChanges();

    expect(oldRequest.observed).toBe(false);
    expect(getSummary).toHaveBeenCalledTimes(2);

    oldRequest.next({ totalUsers: 999, pendingProviders: 0, pendingListings: 0, openReports: 0, suspendedUsers: 0 });
    fixture.detectChanges();

    expect(metric()).toBeUndefined();

    complete(7);

    expect(metric()).toBe('7');
  });

  it('cancels unfinished requests on destruction', () => {
    start();

    const pending = requests[0];

    expect(pending.observed).toBe(true);

    fixture.destroy();

    expect(pending.observed).toBe(false);
  });
});