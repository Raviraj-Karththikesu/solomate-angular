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

import { AdminReports } from './admin-reports';
import { AdminReportsService } from './admin-reports.service';

import {
  DEFAULT_REPORT_QUERY,
  type AdminReportQuery,
  type ReportSummary,
} from './admin-reports.models';

describe('Admin report URL synchronization', () => {
  const getReports = vi.fn();

  const report: ReportSummary = {
    reportId: '00000000-0000-4000-8000-000000000001',
    origin: 'TestOrigin',
    category: 'TestCategory',
    caseStatus: 'Open',
    createdAt: '2026-11-24T08:00:00Z',
  };

  async function setup(
    url = '/admin/reports',
    anonymous = false,
  ) {
    const session = signal<AuthState>(
      anonymous
        ? { status: 'anonymous' }
        : {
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
          },
    );

    getReports.mockReset();

    getReports.mockImplementation(
      (query: AdminReportQuery) => {
        const items = [report].filter(item =>
          (!query.origin || item.origin === query.origin) &&
          (!query.category || item.category === query.category) &&
          (!query.caseStatus || item.caseStatus === query.caseStatus),
        );

        return of({
          items,
          totalCount: items.length,
          page: query.page,
          pageSize: query.pageSize,
        });
      },
    );

    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'admin/reports',
            component: AdminReports,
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
          provide: AdminReportsService,
          useValue: { getReports },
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

      expect(field).not.toBeNull();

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

    function param(name: string) {
      return router.parseUrl(router.url)
        .queryParamMap.get(name);
    }

    return {
      harness,
      router,
      element,
      session,
      setField,
      apply,
      reset,
      settle,
      param,
    };
  }

  it('RURL-01: loads exact category from the URL', async () => {
    await setup(
      '/admin/reports?category=TestCategory',
    );

    expect(getReports).toHaveBeenCalledOnce();

    expect(getReports).toHaveBeenCalledWith({
      ...DEFAULT_REPORT_QUERY,
      category: 'TestCategory',
    });
  });

  it('RURL-02: loads exact origin from the URL', async () => {
    await setup(
      '/admin/reports?origin=TestOrigin',
    );

    expect(getReports).toHaveBeenCalledWith({
      ...DEFAULT_REPORT_QUERY,
      origin: 'TestOrigin',
    });
  });

  it('RURL-03: restores combined route filters', async () => {
    await setup(
      '/admin/reports?origin=TestOrigin' +
      '&category=TestCategory&caseStatus=Open&sort=oldest',
    );

    expect(getReports).toHaveBeenCalledOnce();

    expect(getReports).toHaveBeenCalledWith({
      ...DEFAULT_REPORT_QUERY,
      origin: 'TestOrigin',
      category: 'TestCategory',
      caseStatus: 'Open',
      sort: 'oldest',
    });
  });

  it('RURL-04: synchronizes applied filters', async () => {
    const ctx = await setup();

    ctx.setField('origin', 'TestOrigin');
    ctx.setField('category', 'TestCategory');
    ctx.setField('reportStatus', 'Open');
    ctx.setField('sort', 'oldest');

    await ctx.apply();

    expect(ctx.param('origin')).toBe('TestOrigin');
    expect(ctx.param('category')).toBe('TestCategory');
    expect(ctx.param('caseStatus')).toBe('Open');
    expect(ctx.param('sort')).toBe('oldest');

    expect(getReports).toHaveBeenLastCalledWith({
      ...DEFAULT_REPORT_QUERY,
      origin: 'TestOrigin',
      category: 'TestCategory',
      caseStatus: 'Open',
      sort: 'oldest',
    });
  });

  it('RURL-05: avoids duplicate requests after Apply', async () => {
    const ctx = await setup();

    expect(getReports).toHaveBeenCalledTimes(1);

    ctx.setField('category', 'TestCategory');
    await ctx.apply();

    expect(ctx.param('category')).toBe('TestCategory');
    expect(getReports).toHaveBeenCalledTimes(2);
  });

  it('RURL-06: resets all supported URL filters', async () => {
    const ctx = await setup(
      '/admin/reports?origin=TestOrigin' +
      '&category=TestCategory&caseStatus=Open&sort=oldest',
    );

    await ctx.reset();

    for (const key of [
      'origin',
      'category',
      'caseStatus',
      'sort',
    ]) {
      expect(ctx.param(key)).toBeNull();
    }

    expect(getReports).toHaveBeenLastCalledWith(
      DEFAULT_REPORT_QUERY,
    );

    expect(getReports).toHaveBeenCalledTimes(2);
  });

  it('RURL-07: trims filter values before synchronization', async () => {
    const ctx = await setup();

    ctx.setField('origin', '  TestOrigin  ');
    ctx.setField('category', '  TestCategory  ');

    await ctx.apply();

    expect(ctx.param('origin')).toBe('TestOrigin');
    expect(ctx.param('category')).toBe('TestCategory');
  });

  it('RURL-08: ignores malformed and duplicate URL filters', async () => {
    await setup(
      '/admin/reports?category=First&category=Second' +
      '&caseStatus=Invalid&sort=Invalid&origin=' +
      'X'.repeat(33),
    );

    expect(getReports).toHaveBeenCalledOnce();

    expect(getReports).toHaveBeenCalledWith(
      DEFAULT_REPORT_QUERY,
    );
  });

  it('RURL-09: preserves unrelated URL parameters', async () => {
    const ctx = await setup(
      '/admin/reports?view=list',
    );

    ctx.setField('category', 'TestCategory');
    await ctx.apply();

    expect(ctx.param('view')).toBe('list');

    await ctx.reset();

    expect(ctx.param('category')).toBeNull();
    expect(ctx.param('view')).toBe('list');
  });

  it('RURL-10: preserves filters in report details link', async () => {
    const ctx = await setup(
      '/admin/reports?origin=TestOrigin' +
      '&category=TestCategory&caseStatus=Open&sort=oldest',
    );

    const link = ctx.element.querySelector<HTMLAnchorElement>(
      'tbody a',
    );

    expect(link).not.toBeNull();

    const href = link!.getAttribute('href')!;

    const tree = ctx.router.parseUrl(href);

    expect(href).toContain(
      '/admin/reports/' + report.reportId,
    );

    expect(tree.queryParamMap.get('origin'))
      .toBe('TestOrigin');

    expect(tree.queryParamMap.get('category'))
      .toBe('TestCategory');

    expect(tree.queryParamMap.get('caseStatus'))
      .toBe('Open');

    expect(tree.queryParamMap.get('sort'))
      .toBe('oldest');
  });

  it('RURL-11: reloads when category route changes', async () => {
    const ctx = await setup(
      '/admin/reports?category=TestCategory',
    );

    await ctx.router.navigateByUrl(
      '/admin/reports?category=UnknownCategory',
    );

    await ctx.settle();

    expect(getReports).toHaveBeenCalledTimes(2);

    expect(getReports).toHaveBeenLastCalledWith({
      ...DEFAULT_REPORT_QUERY,
      category: 'UnknownCategory',
    });

    expect(ctx.element.textContent)
      .toContain('No reports found');
  });

  it('RURL-12: blocks anonymous filtered requests', async () => {
    const ctx = await setup(
      '/admin/reports?category=TestCategory&caseStatus=Open',
      true,
    );

    expect(getReports).not.toHaveBeenCalled();

    expect(ctx.element.textContent)
      .toContain('Report records unavailable');
  });
});