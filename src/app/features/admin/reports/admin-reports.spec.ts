import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import {
  TestBed,
  type ComponentFixture,
} from '@angular/core/testing';

import { signal, type WritableSignal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject, Subject } from 'rxjs';
import { By } from '@angular/platform-browser';
import { Pagination } from '../../../shared/components/pagination/pagination';

import { AuthService } from '../../../core/services/auth.service';
import {
  ROLES,
  type AuthState,
} from '../../../core/models/auth.models';

import { AdminReports } from './admin-reports';
import { AdminReportsService } from './admin-reports.service';

import {
  DEFAULT_REPORT_QUERY,
  type AdminReportPage,
  type ReportSummary,
} from './admin-reports.models';

describe('Admin report list component', () => {
  let session: WritableSignal<AuthState>;
  let fixture: ComponentFixture<AdminReports>;
  let requests: Subject<AdminReportPage>[];

  const getReports = vi.fn();

  const user: ReportSummary = {
    reportId: '00000000-0000-4000-8000-000000000001',
    origin: 'TestOrigin',
    category: 'TestCategory',
    caseStatus: 'Open',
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

    getReports.mockReset();
    getReports.mockImplementation(() => {
      const request = new Subject<AdminReportPage>();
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
          provide: AdminReportsService,
          useValue: { getReports },
        },
      ],
    });
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  async function start(): Promise<void> {
    fixture = TestBed.createComponent(AdminReports);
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

    expect(getReports).toHaveBeenCalledOnce();
    expect(getReports).toHaveBeenCalledWith(DEFAULT_REPORT_QUERY);
  });

  it('shows the loading state without fake records', async () => {
    await start();

    expect(element().querySelector('sm-loading-indicator'))
      .not.toBeNull();

    expect(element().querySelector('tbody')).toBeNull();
  });

  it('renders returned report summary and open status', async () => {
    await start();
    respond();

    expect(element().querySelector('tbody')?.textContent)
      .toContain('TestOrigin');

    expect(element().querySelector('sm-status-badge')?.textContent)
      .toContain('Open');
  });

  it('renders a genuine empty result', async () => {
    await start();
    respond([]);

    expect(element().textContent).toContain('No reports found');
    expect(element().textContent).toContain('0 matching reports');
  });

  it('does not request reports for anonymous users', async () => {
    session.set({ status: 'anonymous' });

    await start();

    expect(getReports).not.toHaveBeenCalled();
    expect(element().textContent)
      .toContain('Report records unavailable');
  });

  it('clears records after logout', async () => {
    await start();
    respond();

    session.set({ status: 'anonymous' });
    fixture.detectChanges();

    expect(element().textContent).not.toContain('TestOrigin');
    expect(element().textContent)
      .toContain('Report records unavailable');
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

  it('applies origin filter and resets the requested page', async () => {
    await start();

    const input = element().querySelector<HTMLInputElement>(
      'input[name="origin"]',
    )!;

    input.value = 'TestOrigin';
    input.dispatchEvent(new Event('input', { bubbles: true }));

    const form = element().querySelector('form')!;

    form.dispatchEvent(new Event('submit', {
      bubbles: true,
      cancelable: true,
    }));

    fixture.detectChanges();

    expect(getReports).toHaveBeenLastCalledWith({
      ...DEFAULT_REPORT_QUERY,
      origin: 'TestOrigin',
      category: undefined,
      caseStatus: undefined,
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

    expect(getReports).toHaveBeenLastCalledWith(DEFAULT_REPORT_QUERY);
  });

  it('does not expose report mutation actions in the list', async () => {
    await start();
    respond();

    expect(element().querySelector('tbody button')).toBeNull();
  });

  it('applies status and sort filters', async () => {
    await start();
    const category = element().querySelector<HTMLInputElement>('input[name="category"]')!;
    category.value = 'TestCategory';
    category.dispatchEvent(new Event('input', { bubbles: true }));
    for (const [name, value] of [['reportStatus', 'Dismissed'], ['sort', 'oldest']]) {
      const select = element().querySelector<HTMLSelectElement>(`select[name="${name}"]`)!;
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    element().querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(getReports).toHaveBeenLastCalledWith({ ...DEFAULT_REPORT_QUERY, origin: undefined, category: 'TestCategory', caseStatus: 'Dismissed', sort: 'oldest' });
  });
  it('requests the selected server page', async () => {
    await start();
    respond([user], 41);
    fixture.debugElement.query(By.directive(Pagination)).componentInstance.pageChange.emit(2);
    expect(getReports).toHaveBeenLastCalledWith({ ...DEFAULT_REPORT_QUERY, page: 2 });
  });
  it('resets page when page size changes', async () => {
    await start();
    respond([user], 41);
    fixture.debugElement.query(By.directive(Pagination)).componentInstance.pageSizeChange.emit(50);
    expect(getReports).toHaveBeenLastCalledWith({ ...DEFAULT_REPORT_QUERY, pageSize: 50 });
  });

  describe('Route-filter regression', () => {
    let routeParams: BehaviorSubject<
      ReturnType<typeof convertToParamMap>
    >;

    function configureRoute(status: string): void {
      routeParams = new BehaviorSubject(
        convertToParamMap({ caseStatus: status }),
      );

      TestBed.overrideProvider(ActivatedRoute, {
        useValue: {
          snapshot: {
            queryParamMap: routeParams.value,
          },
          queryParamMap: routeParams,
        },
      });
    }

    it.each([
      'Open',
      'Reviewing',
      'Resolved',
      'Dismissed',
    ] as const)(
      'applies supported URL status %s on the first request',
      async status => {
        configureRoute(status);

        await start();

        expect(getReports).toHaveBeenCalledOnce();

        expect(getReports).toHaveBeenCalledWith({
          ...DEFAULT_REPORT_QUERY,
          caseStatus: status,
        });

        const select =
          element().querySelector<HTMLSelectElement>(
            'select[name="reportStatus"]',
          );

        expect(select?.value).toBe(status);
      },
    );

    it('ignores an unsupported URL status', async () => {
      configureRoute('InvalidStatus');

      await start();

      expect(getReports).toHaveBeenCalledOnce();
      expect(getReports).toHaveBeenCalledWith(
        DEFAULT_REPORT_QUERY,
      );
    });

    it('reloads when the route status changes', async () => {
      configureRoute('Open');

      await start();

      const previous = requests[0];

      routeParams.next(
        convertToParamMap({
          caseStatus: 'Reviewing',
        }),
      );

      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(previous.observed).toBe(false);

      expect(getReports).toHaveBeenLastCalledWith({
        ...DEFAULT_REPORT_QUERY,
        caseStatus: 'Reviewing',
      });
    });

    it('blocks anonymous filtered access', async () => {
      configureRoute('Open');

      session.set({ status: 'anonymous' });

      await start();

      expect(getReports).not.toHaveBeenCalled();
    });

    it('clears the URL status when Reset is clicked', async () => {
      configureRoute('Open');

      const router = TestBed.inject(Router);

      const navigate = vi.spyOn(router, 'navigate')
        .mockImplementation(async () => {
          routeParams.next(convertToParamMap({}));
          return true;
        });

      await start();

      const reset = Array.from(
        element().querySelectorAll('button'),
      ).find(
        button => button.textContent?.trim() === 'Reset',
      );

      expect(reset).toBeDefined();

      reset!.click();

      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(navigate).toHaveBeenCalledWith(
        [],
        expect.objectContaining({
          queryParams: { caseStatus: null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        }),
      );

      expect(getReports).toHaveBeenLastCalledWith(
        DEFAULT_REPORT_QUERY,
      );

      navigate.mockRestore();
    });
  });

});