import { AdminAuditService } from '../audit/admin-audit.service';
import {
  DEFAULT_AUDIT_QUERY,
  type AdminAuditEvent,
  type AdminAuditPage,
} from '../audit/admin-audit.models';
import { provideRouter } from '@angular/router';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { signal, type WritableSignal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { AdminReportsService } from '../reports/admin-reports.service';
import type {
  AdminReportQuery,
  ReportSummary,
} from '../reports/admin-reports.models';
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
  const getReports = vi.fn();
  const getAuditEvents = vi.fn();

  const sampleAudit: AdminAuditEvent = {
    auditId: '00000000-0000-4000-8000-000000000010',
    actorUserId: '00000000-0000-4000-8000-000000000002',
    action: 'ReportResolved',
    targetType: 'Report',
    targetId: null,
    createdAt: '2026-11-24T08:00:00Z',
  };

  function auditPage(
    items: AdminAuditEvent[] = []
  ): AdminAuditPage {
    return {
      items,
      totalCount: items.length,
      page: 1,
      pageSize: 20,
    };
  }

  const sampleReport: ReportSummary = {
    reportId: '00000000-0000-4000-8000-000000000001',
    origin: 'TestOrigin',
    category: 'TestCategory',
    caseStatus: 'Open',
    createdAt: '2026-11-24T08:00:00Z',
  };

  function reportPage(items: ReportSummary[]) {
    return {
      items,
      totalCount: items.length,
      page: 1,
      pageSize: 3,
    };
  }

  beforeEach(() => {
    session = signal<AuthState>(administrator());
    requests = [];

    getSummary.mockReset();
    getReports.mockReset();
    getAuditEvents.mockReset();
    getAuditEvents.mockReturnValue(of(auditPage()));
    getReports.mockReturnValue(of(reportPage([])));
    getSummary.mockImplementation(() => {
      const request = new Subject<DashboardSummary>();
      requests.push(request);
      return request;
    });

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AdminAuditService,
          useValue: { getAuditEvents },
        },
        {
          provide: AuthService,
          useValue: {
            state: session.asReadonly(),
            currentState: () => session(),
          },
        },
        {
          provide: AdminReportsService,
          useValue: { getReports },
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
    request.next({ totalUsers });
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

    oldRequest.next({ totalUsers: 999 });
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
  it('links Total Users to User Management', () => {
    start();
    complete(42);

    const link = element().querySelector(
      'a.metric-link'
    );

    expect(link).not.toBeNull();
    expect(link?.getAttribute('href'))
      .toBe('/admin/users');
    expect(link?.textContent)
      .toContain('Total Users');
  });

  it('links Open Reports to the filtered report list', () => {
    start();
    complete(42);

    const link = element().querySelector(
      'a[aria-label="View open reports"]'
    );

    expect(link).not.toBeNull();
    expect(link?.getAttribute('href'))
      .toBe('/admin/reports?caseStatus=Open');
  });


  it('renders validated optional dashboard counts', () => {
    start();

    requests[0].next({
      totalUsers: 42,
      restrictedAccounts: 3,
      openReports: 5,
    });

    requests[0].complete();
    fixture.detectChanges();

    const values = Array.from(
      element().querySelectorAll('.metric-value')
    ).map(item => item.textContent?.trim());

    expect(values).toEqual(['42', '3', '5', '—']);
  });

  it('distinguishes genuine zero counts from unavailable counts', () => {
    start();

    requests[0].next({
      totalUsers: 42,
      restrictedAccounts: 0,
      openReports: 0,
    });

    requests[0].complete();
    fixture.detectChanges();

    const values = Array.from(
      element().querySelectorAll('.metric-value')
    ).map(item => item.textContent?.trim());

    expect(values).toEqual(['42', '0', '0', '—']);
  });

  it('does not fabricate missing optional dashboard counts', () => {
    start();
    complete(42);

    const values = Array.from(
      element().querySelectorAll('.metric-value')
    ).map(item => item.textContent?.trim());

    expect(values).toEqual(['42', '—', '—', '—']);
  });

  it('requests only open and reviewing report queues', () => {
    start();
    complete(42);

    expect(getReports).toHaveBeenCalledTimes(2);

    expect(getReports).toHaveBeenCalledWith({
      sort: 'newest',
      page: 1,
      pageSize: 3,
      caseStatus: 'Open',
    });

    expect(getReports).toHaveBeenCalledWith({
      sort: 'newest',
      page: 1,
      pageSize: 3,
      caseStatus: 'Reviewing',
    });
  });

  it('renders a review link for the returned report', () => {
    getReports.mockImplementation((q: AdminReportQuery) =>
      of(reportPage(
        q.caseStatus === 'Open' ? [sampleReport] : []
      ))
    );

    start();
    complete(42);

    const link = element().querySelector('.review-link');

    expect(link?.getAttribute('href')).toBe(
      '/admin/reports/' + sampleReport.reportId +
      '?caseStatus=Open'
    );

    expect(element().textContent).toContain('TestOrigin');
  });

  it('shows an empty state for an empty review queue', () => {
    start();
    complete(42);

    expect(element().textContent).toContain(
      'No reports requiring review'
    );

    expect(element().querySelector('.review-link')).toBeNull();
  });

  it('does not request report data for anonymous sessions', () => {
    session.set({ status: 'anonymous' });

    start();

    expect(getReports).not.toHaveBeenCalled();
  });

  it('excludes closed reports from the review queue', () => {
    getReports.mockReturnValue(of(reportPage([
      { ...sampleReport, caseStatus: 'Resolved' },
      { ...sampleReport, caseStatus: 'Dismissed' },
    ])));

    start();
    complete(42);

    expect(element().querySelector('.review-link')).toBeNull();
  });

  it('shows a safe error when the review queue fails', () => {
    getReports.mockReturnValue(
      throwError(() => new HttpErrorResponse({
        status: 503,
      }))
    );

    start();
    complete(42);

    expect(element().querySelector(
      '.review-panel sm-error-state'
    )).not.toBeNull();

    expect(element().querySelector('.review-link')).toBeNull();
    expect(metric()).toBe('42');
  });

  it('shows report loading while requests are pending', () => {
    getReports.mockReturnValue(
      new Subject<ReturnType<typeof reportPage>>()
    );

    start();
    complete(42);

    expect(element().querySelector(
      '.review-panel sm-loading-indicator'
    )).not.toBeNull();
  });

  it('cancels report requests when the session is cleared', () => {
    const pending = new Subject<ReturnType<typeof reportPage>>();

    getReports.mockReturnValue(pending);

    start();
    complete(42);

    expect(pending.observed).toBe(true);

    session.set({ status: 'anonymous' });
    fixture.detectChanges();

    expect(pending.observed).toBe(false);
    expect(element().querySelector('.review-panel')).toBeNull();
  });

  it('renders exactly three dashboard quick actions', () => {
    start();
    complete(42);

    const actions = element().querySelectorAll(
      '.quick-actions-panel a.quick-action'
    );

    expect(actions.length).toBe(3);
  });

  it.each([
    ['Find a user', '/admin/users'],
    ['Review reports', '/admin/reports'],
    ['View audit history', '/admin/audit'],
  ])('links %s to %s', (label, route) => {
    start();
    complete(42);

    const actions = Array.from(
      element().querySelectorAll(
        '.quick-actions-panel a.quick-action'
      )
    );

    const link = actions.find(item =>
      item.querySelector('.quick-action-text')
        ?.textContent?.trim() === label
    );

    expect(link).toBeDefined();
    expect(link?.getAttribute('href')).toBe(route);
  });

  it('hides quick actions for anonymous sessions', () => {
    session.set({ status: 'anonymous' });

    start();

    expect(element().querySelector(
      '.quick-actions-panel'
    )).toBeNull();
  });

  it('clears quick actions when the session is cleared', () => {
    start();
    complete(42);

    session.set({ status: 'anonymous' });
    fixture.detectChanges();

    expect(element().querySelector(
      '.quick-actions-panel'
    )).toBeNull();
  });

  it('excludes conditional demo panels from the release candidate', () => {
    start();
    complete(42);

    expect(element().querySelector(
      '.conditional-panel'
    )).toBeNull();

    expect(element().querySelectorAll(
      '.conditional-card'
    ).length).toBe(0);
  });

  it('does not advertise unapproved conditional features', () => {
    start();
    complete(42);

    for (const title of [
      'Conditional Design Previews',
      'Provider Applications',
      'Listing Review',
      'HelpMe Oversight',
    ]) {
      expect(element().textContent).not.toContain(title);
    }
  });

  it('preserves approved dashboard sections without demo features', () => {
    start();
    complete(42);

    expect(element().textContent).toContain(
      'Reports Requiring Review'
    );

    expect(element().querySelector(
      '.quick-actions-panel'
    )).not.toBeNull();

    expect(element().querySelector(
      '.activity-panel'
    )).not.toBeNull();

    expect(element().querySelector(
      '.conditional-panel'
    )).toBeNull();
  });


  it('hides conditional previews for anonymous sessions', () => {
    session.set({ status: 'anonymous' });

    start();

    expect(element().querySelector(
      '.conditional-panel'
    )).toBeNull();
  });

  it('clears conditional previews when the session is cleared', () => {
    start();
    complete(42);

    session.set({ status: 'anonymous' });
    fixture.detectChanges();

    expect(element().querySelector(
      '.conditional-panel'
    )).toBeNull();
  });

  it('requests the newest authorized audit page', () => {
    start();
    complete(42);

    expect(getAuditEvents).toHaveBeenCalledOnce();
    expect(getAuditEvents).toHaveBeenCalledWith(
      DEFAULT_AUDIT_QUERY
    );
  });

  it('renders actual audit fields and nullable target', () => {
    getAuditEvents.mockReturnValue(
      of(auditPage([sampleAudit]))
    );

    start();
    complete(42);

    const table = element().querySelector('.activity-table');

    expect(table?.textContent).toContain('Report resolved');
    expect(table?.textContent).toContain('24 Nov 2026, 08:00');
    expect(table?.textContent).toContain('ID not recorded');
    expect(table?.textContent).toContain('Recorded');
  });

  it('limits activity to three returned events', () => {
    const items = Array.from({ length: 5 }, (_, i) => ({
      ...sampleAudit,
      auditId: '00000000-0000-4000-8000-00000000001' + i,
    }));

    getAuditEvents.mockReturnValue(of(auditPage(items)));

    start();
    complete(42);

    expect(element().querySelectorAll(
      '.activity-table tbody tr'
    ).length).toBe(3);
  });

  it('renders a genuine empty activity state', () => {
    start();
    complete(42);

    expect(element().textContent).toContain(
      'No recent administrative activity'
    );

    expect(element().querySelector(
      '.activity-table tbody'
    )).toBeNull();
  });

  it('shows activity loading independently', () => {
    getAuditEvents.mockReturnValue(
      new Subject<AdminAuditPage>()
    );

    start();
    complete(42);

    expect(element().querySelector(
      '.activity-panel sm-loading-indicator'
    )).not.toBeNull();

    expect(metric()).toBe('42');
  });

  it('links activity to the existing audit history', () => {
    start();
    complete(42);

    expect(element().querySelector(
      '.activity-panel a'
    )?.getAttribute('href')).toBe('/admin/audit');
  });

  it('does not request audit data for anonymous sessions', () => {
    session.set({ status: 'anonymous' });

    start();

    expect(getAuditEvents).not.toHaveBeenCalled();
    expect(element().querySelector(
      '.activity-panel'
    )).toBeNull();
  });

  it('cancels pending activity requests on logout', () => {
    const pending = new Subject<AdminAuditPage>();

    getAuditEvents.mockReturnValue(pending);

    start();
    complete(42);

    expect(pending.observed).toBe(true);

    session.set({ status: 'anonymous' });
    fixture.detectChanges();

    expect(pending.observed).toBe(false);
    expect(element().querySelector(
      '.activity-panel'
    )).toBeNull();
  });

  it('cancels activity requests on destruction', () => {
    const pending = new Subject<AdminAuditPage>();

    getAuditEvents.mockReturnValue(pending);

    start();
    complete(42);

    expect(pending.observed).toBe(true);

    fixture.destroy();

    expect(pending.observed).toBe(false);
  });

  it('sanitizes activity service failures', () => {
    getAuditEvents.mockReturnValue(
      throwError(() => new HttpErrorResponse({
        status: 503,
        error: { title: 'private database details' },
      }))
    );

    start();
    complete(42);

    const panel = element().querySelector('.activity-panel');

    expect(panel?.querySelector('sm-error-state'))
      .not.toBeNull();

    expect(panel?.textContent)
      .not.toContain('private database details');

    expect(metric()).toBe('42');
  });

  it.each([401, 403])(
    'does not offer activity retry for HTTP %s',
    status => {
      getAuditEvents.mockReturnValue(
        throwError(() => new HttpErrorResponse({ status }))
      );

      start();
      complete(42);

      expect(element().querySelector(
        '.activity-panel sm-error-state'
      )).not.toBeNull();

      expect(element().querySelector(
        '.activity-panel button'
      )).toBeNull();
    }
  );

  it('retries activity independently on user request', () => {
    getAuditEvents.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 503 }))
    );

    start();
    complete(42);

    getAuditEvents.mockReturnValue(
      of(auditPage([sampleAudit]))
    );

    const retry = element().querySelector<HTMLButtonElement>(
      '.activity-panel sm-error-state button'
    );

    expect(retry).not.toBeNull();
    retry!.click();
    fixture.detectChanges();

    expect(getAuditEvents).toHaveBeenCalledTimes(2);
    expect(getSummary).toHaveBeenCalledTimes(1);

    expect(element().querySelector('.activity-table'))
      .not.toBeNull();
  });

  it('refreshes activity with the dashboard', () => {
    start();
    complete(42);

    const refresh = element().querySelector<HTMLButtonElement>(
      '.metric-actions button'
    );

    refresh!.click();
    fixture.detectChanges();

    complete(43);

    expect(getAuditEvents).toHaveBeenCalledTimes(2);
    expect(metric()).toBe('43');
  });

  it('does not expose audit mutation controls', () => {
    getAuditEvents.mockReturnValue(
      of(auditPage([sampleAudit]))
    );

    start();
    complete(42);

    expect(element().querySelector(
      '.activity-table tbody button, ' +
      '.activity-table tbody a, ' +
      '.activity-table tbody input'
    )).toBeNull();
  });
});
