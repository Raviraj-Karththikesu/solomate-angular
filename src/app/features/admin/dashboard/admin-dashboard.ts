import { AdminAuditService } from '../audit/admin-audit.service';
import {
  DEFAULT_AUDIT_QUERY,
  type AdminAuditEvent,
} from '../audit/admin-audit.models';
import { DatePipe } from '@angular/common';
import { forkJoin, map } from 'rxjs';
import { AdminReportsService } from '../reports/admin-reports.service';
import {
  DEFAULT_REPORT_QUERY,
  type ReportSummary,
} from '../reports/admin-reports.models';

import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  inject,
  signal,
  effect,
  untracked,
} from '@angular/core';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Subscription } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { ROLES, type AuthState } from '../../../core/models/auth.models';

import {
  normalizeHttpError,
  type CommonHttpError,
} from '../../../core/services/http-error';

import { EmptyState } from '../../../shared/components/empty-state/empty-state';
import { ErrorState } from '../../../shared/components/error-state/error-state';
import { LoadingIndicator } from '../../../shared/components/loading-indicator/loading-indicator';
import { Button } from '../../../shared/directives/button';

import { AdminDashboardService } from './admin-dashboard.service';
import type { DashboardSummary } from './admin-dashboard.models';

type ReviewQueueState =
  | { status: 'unavailable' }
  | { status: 'loading' }
  | { status: 'success'; reports: readonly ReportSummary[] }
  | { status: 'error'; error: CommonHttpError };

type ActivityState =
  | { status: 'unavailable' }
  | { status: 'loading' }
  | { status: 'success'; events: readonly AdminAuditEvent[] }
  | { status: 'error'; error: CommonHttpError };

type DashboardState =
  | { status: 'unavailable' }
  | { status: 'loading' }
  | { status: 'success'; summary: DashboardSummary }
  | { status: 'error'; error: CommonHttpError };

@Component({
  selector: 'sm-admin-dashboard',
  imports: [
    DatePipe,
    RouterLink,
    EmptyState,
    ErrorState,
    LoadingIndicator,
    Button,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sm-stack recovered-dashboard">

      <header class="sm-section-header">
        <h1 class="sm-section-heading">Admin Dashboard</h1>
        <p class="sm-secondary-text">
          System administration overview
        </p>
      </header>

      <section class="hero-banner">
        <img
          src="/approved-dashboard-hero.png"
          alt="Welcome back, Administrator. Manage accounts, review reports and monitor platform activity."
          class="approved-hero-image"
        />
      </section>

      @if (state(); as current) {
        @switch (current.status) {

          @case ('unavailable') {
            <sm-empty-state
              title="Dashboard data unavailable"
              description="An authenticated administrator session is required."
            />
          }

          @case ('loading') {
            <sm-loading-indicator
              presentation="section"
              text="Loading dashboard statistics"
            />
          }

          @case ('error') {
            <sm-error-state
              [error]="current.error"
              [retryEnabled]="
                current.error.status !== 401 &&
                current.error.status !== 403
              "
              (retry)="load()"
            />
          }

          @case ('success') {

            <div class="stats-grid">

              <a class="sm-card metric-card metric-link" routerLink="/admin/users" aria-label="View all registered users">
                <span class="metric-icon users"
                      aria-hidden="true">
                  <svg viewBox="0 0 24 24"
                    fill="none" stroke="currentColor"
                    stroke-width="1.7">
                    <circle cx="10" cy="8" r="4"/>
                    <path d="M2 22v-3a8 8 0 0 1 16 0v3"/>
                    <path d="M17 4a4 4 0 0 1 0 8M22 22v-3a7 7 0 0 0-4-6"/>
                  </svg>
                </span>
                <div>
                  <h2>Total Users</h2>
                  <p class="metric-value"
                     aria-live="polite">
                    {{ current.summary.totalUsers }}
                  </p>
                  <p class="metric-note">
                    Registered accounts
                  </p>
                </div>
              </a>

              <article class="sm-card metric-card">
                <span class="metric-icon restricted"
                      aria-hidden="true">
                  <svg viewBox="0 0 24 24"
                    fill="none" stroke="currentColor"
                    stroke-width="1.8">
                    <path d="M12 3L2 21h20L12 3Z"/>
                    <path d="M12 9v5m0 3v1"/>
                  </svg>
                </span>
                <div>
                  <h2>Restricted Accounts</h2>
                  <p class="metric-value">
                    {{ current.summary.restrictedAccounts ?? '—' }}
                  </p>
                  @if (current.summary.restrictedAccounts === undefined) {
                    <p class="metric-note">Data unavailable</p>
                  }
                </div>
              </article>

              <a class="sm-card metric-card metric-link" routerLink="/admin/reports" [queryParams]="{ caseStatus: 'Open' }" aria-label="View open reports">
                <span class="metric-icon reports"
                      aria-hidden="true">
                  <svg viewBox="0 0 24 24"
                    fill="none" stroke="currentColor"
                    stroke-width="1.8">
                    <rect x="4" y="3"
                          width="16" height="18" rx="2"/>
                    <path d="M8 8h8M8 12h8M8 16h5"/>
                  </svg>
                </span>
                <div>
                  <h2>Open Reports</h2>
                  <p class="metric-value">
                    {{ current.summary.openReports ?? '—' }}
                  </p>
                  @if (current.summary.openReports === undefined) {
                    <p class="metric-note">Data unavailable</p>
                  }
                </div>
              </a>

              <article class="sm-card metric-card">
                <span class="metric-icon notifications"
                      aria-hidden="true">
                  <svg viewBox="0 0 24 24"
                    fill="none" stroke="currentColor"
                    stroke-width="1.8">
                    <rect x="3" y="5"
                          width="18" height="14" rx="2"/>
                    <path d="m3 6 9 7 9-7"/>
                  </svg>
                </span>
                <div>
                  <h2>Unread Notifications</h2>
                  <p class="metric-value">&mdash;</p>
                  <p class="metric-note">
                    Data unavailable
                  </p>
                </div>
              </article>

            </div>

            <div class="dashboard-workspace">
            <section class="sm-card review-panel"
                     aria-labelledby="review-heading">

              <header class="review-header">
                <h2 id="review-heading">
                  Reports Requiring Review
                </h2>
                <a routerLink="/admin/reports">
                  View all reports
                </a>
              </header>

              @if (reviewState(); as queue) {
                @switch (queue.status) {
                  @case ('unavailable') {
                    <p class="metric-note">
                      Report records unavailable.
                    </p>
                  }

                  @case ('loading') {
                    <sm-loading-indicator
                      presentation="section"
                      text="Loading reports requiring review"
                    />
                  }

                  @case ('error') {
                    <sm-error-state
                      [error]="queue.error"
                      [retryEnabled]="
                        queue.error.status !== 401 &&
                        queue.error.status !== 403
                      "
                      (retry)="loadReviewQueue()"
                    />
                  }

                  @case ('success') {
                    @if (queue.reports.length === 0) {
                      <sm-empty-state
                        title="No reports requiring review"
                        description="There are no open or reviewing reports."
                      />
                    } @else {
                      <div class="review-table-scroll"
                           role="region"
                           tabindex="0"
                           aria-label="Reports requiring review">

                        <table class="review-table">
                          <thead>
                            <tr>
                              <th scope="col">Report ID</th>
                              <th scope="col">Source</th>
                              <th scope="col">Submitted</th>
                              <th scope="col">Status</th>
                              <th scope="col">Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            @for (report of queue.reports;
                                  track report.reportId) {
                              <tr>
                                <td class="report-id"
                                    [title]="report.reportId">
                                  {{ report.reportId.slice(0, 8) }}...
                                </td>
                                <td>{{ report.origin }}</td>
                                <td>
                                  {{ report.createdAt | date:'dd MMM yyyy':'UTC' }}
                                </td>
                                <td>
                                  <span class="review-status"
                                    [class.in-review]="report.caseStatus === 'Reviewing'">
                                    {{ report.caseStatus === 'Reviewing'
                                      ? 'In Review' : report.caseStatus }}
                                  </span>
                                </td>
                                <td>
                                  <a class="review-link"
                                     [routerLink]="['/admin/reports', report.reportId]"
                                     [queryParams]="{ caseStatus: report.caseStatus }"
                                     [attr.aria-label]="'Review report ' + report.reportId">
                                    Review
                                  </a>
                                </td>
                              </tr>
                            }
                          </tbody>
                        </table>

                      </div>
                    }
                  }
                }
              }
            </section>

            <section class="sm-card quick-actions-panel"
                     aria-labelledby="quick-actions-heading">

              <h2 id="quick-actions-heading">
                Quick Actions
              </h2>

              <nav class="quick-actions-list"
                   aria-label="Dashboard quick actions">

                <a class="quick-action"
                   routerLink="/admin/users">

                  <span class="quick-action-icon"
                        aria-hidden="true">
                    <svg viewBox="0 0 24 24"
                         fill="none"
                         stroke="currentColor"
                         stroke-width="1.7"
                         stroke-linecap="round"
                         stroke-linejoin="round">
                      <circle cx="9" cy="7" r="4"/>
                      <path d="M2 21v-3a7 7 0 0 1 10-6"/>
                      <circle cx="17" cy="16" r="4"/>
                      <path d="m20 19 3 3"/>
                    </svg>
                  </span>

                  <span class="quick-action-text">
                    Find a user
                  </span>

                  <span class="quick-chevron"
                        aria-hidden="true">
                    &#8250;
                  </span>

                </a>

                <a class="quick-action"
                   routerLink="/admin/reports">

                  <span class="quick-action-icon"
                        aria-hidden="true">
                    <svg viewBox="0 0 24 24"
                         fill="none"
                         stroke="currentColor"
                         stroke-width="1.7"
                         stroke-linecap="round"
                         stroke-linejoin="round">
                      <rect x="5" y="4"
                            width="14" height="18" rx="2"/>
                      <rect x="9" y="2"
                            width="6" height="4" rx="1"/>
                      <path d="M9 11h6M9 15h6M9 19h4"/>
                    </svg>
                  </span>

                  <span class="quick-action-text">
                    Review reports
                  </span>

                  <span class="quick-chevron"
                        aria-hidden="true">
                    &#8250;
                  </span>

                </a>

                <a class="quick-action"
                   routerLink="/admin/audit">

                  <span class="quick-action-icon"
                        aria-hidden="true">
                    <svg viewBox="0 0 24 24"
                         fill="none"
                         stroke="currentColor"
                         stroke-width="1.7"
                         stroke-linecap="round"
                         stroke-linejoin="round">
                      <path d="M3 12a9 9 0 1 1 3 7"/>
                      <path d="M3 5v7h7"/>
                      <path d="M12 7v5l4 2"/>
                    </svg>
                  </span>

                  <span class="quick-action-text">
                    View audit history
                  </span>

                  <span class="quick-chevron"
                        aria-hidden="true">
                    &#8250;
                  </span>

                </a>

              </nav>
            </section>
            </div>

            <section class="sm-card activity-panel"
         aria-labelledby="activity-heading">

  <header class="review-header">
    <h2 id="activity-heading">
      Recent Administrative Activity
    </h2>

    <a routerLink="/admin/audit">
      View audit history
    </a>
  </header>

  @if (activityState(); as activity) {
    @switch (activity.status) {

      @case ('unavailable') {
        <p class="metric-note">
          Administrative activity unavailable.
        </p>
      }

      @case ('loading') {
        <sm-loading-indicator
          presentation="section"
          text="Loading administrative activity"
        />
      }

      @case ('error') {
        <sm-error-state
          [error]="activity.error"
          [retryEnabled]="
            activity.error.status !== 401 &&
            activity.error.status !== 403
          "
          (retry)="loadActivity()"
        />
      }

      @case ('success') {
        @if (activity.events.length === 0) {
          <sm-empty-state
            title="No recent administrative activity"
            description="No audit events are available."
          />
        } @else {

          <div class="review-table-scroll"
               role="region"
               tabindex="0"
               aria-label="Recent administrative activity">

            <table class="review-table activity-table">
              <thead>
                <tr>
                  <th scope="col">Time (UTC)</th>
                  <th scope="col">Action</th>
                  <th scope="col">Target</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>

              <tbody>
                @for (event of activity.events;
                      track event.auditId) {
                  <tr>
                    <td>
                      {{ event.createdAt |
                         date:'dd MMM yyyy, HH:mm':'UTC' }}
                    </td>

                    <td>
                      {{ activityLabel(event.action) }}
                    </td>

                    <td>
                      {{ event.targetType }}

                      @if (event.targetId; as targetId) {
                        <span class="activity-target"
                              [title]="targetId">
                          {{ targetId }}
                        </span>
                      } @else {
                        <span class="activity-target">
                          ID not recorded
                        </span>
                      }
                    </td>

                    <td>
                      <span class="activity-status">
                        Recorded
                      </span>
                    </td>
                  </tr>
                }
              </tbody>
            </table>

          </div>
        }
      }
    }
  }
</section>

<div class="metric-actions">
              <button smButton="outline"
                      (click)="load()">
                Refresh dashboard
              </button>
            </div>

          }
        }
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .recovered-dashboard {
      width: 100%;
      gap: 14px;
    }

    .hero-banner {
      width: 100%;
      min-width: 0;
      border-radius: 16px;
      overflow: hidden;
    }

    .approved-hero-image {
      display: block;
      width: 100%;
      height: auto;
    }

    .stats-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
    }

    .metric-card {
      display: flex;
      flex-direction: row;
      align-items: center;
      gap: 10px;
      min-width: 0;
      min-height: 88px;
      padding: 14px;
      border: 1px solid #d8e3da;
      border-radius: 16px;
      background: #ffffff;
      box-shadow: 0 2px 4px
        rgba(7, 63, 44, 0.06);
    }

    .metric-link {
      text-decoration: none;
      color: inherit;
      cursor: pointer;
    }

    .metric-link:hover {
      border-color: #159447;
    }

    .metric-link:focus-visible {
      outline: 3px solid #08734b;
      outline-offset: 3px;
    }

    .metric-card h2 {
      margin: 0 0 8px;
      font-size: 14px;
      font-weight: 700;
      color: #103d2c;
    }

    .metric-icon {
      display: grid;
      place-items: center;
      flex-shrink: 0;
      width: 38px;
      height: 38px;
      border-radius: 12px;
    }

    .metric-icon svg {
      width: 23px;
      height: 23px;
    }

    .users {
      color: #08734b;
      background: #e5f3e8;
    }

    .restricted {
      color: #b13d53;
      background: #fce8ec;
    }

    .reports {
      color: #98651d;
      background: #fff0d5;
    }

    .notifications {
      color: #246f98;
      background: #e4f3fc;
    }

    .metric-value {
      margin: 0;
      color: #103d2c;
      font-size: 26px;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }

    .metric-note {
      margin: 5px 0 0;
      color: #52665a;
      font-size: 12px;
    }

    .review-panel {
      min-width: 0;
      padding: 18px;
      background: #ffffff;
      border: 1px solid #d8e3da;
      border-radius: 14px;
    }

    .review-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
      margin-bottom: 14px;
    }

    .review-header h2 {
      margin: 0;
      color: #103d2c;
      font-size: 17px;
      font-weight: 700;
    }

    .review-header a {
      color: #08734b;
      font-size: 13px;
      font-weight: 600;
    }

    .review-table-scroll {
      max-width: 100%;
      overflow-x: auto;
    }

    .review-table {
      width: 100%;
      min-width: 540px;
      border-collapse: collapse;
      text-align: left;
      font-size: 13px;
    }

    .review-table th {
      padding: 12px 10px;
      color: #103d2c;
      background: #e8f3e7;
      white-space: nowrap;
    }

    .review-table td {
      padding: 12px 10px;
      border-bottom: 1px solid #e5ebe5;
      overflow-wrap: anywhere;
    }

    .report-id {
      font-weight: 600;
      color: #103d2c;
    }

    .review-status {
      display: inline-block;
      padding: 5px 9px;
      border-radius: 12px;
      background: #fce8ec;
      color: #923449;
      font-size: 12px;
      white-space: nowrap;
    }

    .review-status.in-review {
      background: #fff0d5;
      color: #805318;
    }

    .review-link {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 44px;
      padding: 8px 14px;
      border-radius: 8px;
      background: #073f2c;
      color: #ffffff;
      text-decoration: none;
      font-weight: 600;
    }

    .review-link:hover {
      background: #103d2c;
    }

    .review-link:focus-visible,
    .review-table-scroll:focus-visible {
      outline: 3px solid #159447;
      outline-offset: 2px;
    }

    .dashboard-workspace {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
      gap: 16px;
      align-items: stretch;
      min-width: 0;
    }

    .quick-actions-panel {
      min-width: 0;
      padding: 18px;
      background: #ffffff;
      border: 1px solid #d8e3da;
      border-radius: 14px;
    }

    .quick-actions-panel h2 {
      margin: 0 0 16px;
      color: #103d2c;
      font-size: 17px;
      font-weight: 700;
    }

    .quick-actions-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .quick-action {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 64px;
      padding: 12px;
      border: 1px solid #dce8dc;
      border-radius: 10px;
      background: #f4f8f3;
      color: #103d2c;
      text-decoration: none;
      transition: background-color 150ms,
                  border-color 150ms;
    }

    .quick-action:hover {
      background: #e8f3e7;
      border-color: #159447;
    }

    .quick-action:focus-visible {
      outline: 3px solid #08734b;
      outline-offset: 3px;
    }

    .quick-action-icon {
      display: grid;
      place-items: center;
      flex-shrink: 0;
      width: 38px;
      height: 38px;
      border-radius: 10px;
      background: #e0efe0;
      color: #073f2c;
    }

    .quick-action-icon svg {
      width: 23px;
      height: 23px;
    }

    .quick-action-text {
      flex: 1;
      min-width: 0;
      font-size: 14px;
      font-weight: 600;
      overflow-wrap: anywhere;
    }

    .quick-chevron {
      flex-shrink: 0;
      font-size: 24px;
      color: #08734b;
    }

    @media (max-width: 1100px) {
      .dashboard-workspace {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .quick-action {
        transition: none;
      }
    }

    .activity-panel {
  min-width: 0;
  padding: 18px;
  background: #ffffff;
  border: 1px solid #d8e3da;
  border-radius: 14px;
}

.activity-table {
  min-width: 560px;
}

.activity-target {
  display: block;
  margin-top: 4px;
  color: #52665a;
  font-size: 12px;
  overflow-wrap: anywhere;
}

.activity-status {
  display: inline-block;
  padding: 5px 10px;
  border-radius: 12px;
  background: #e8f3e7;
  color: #073f2c;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.activity-panel a:focus-visible {
  outline: 3px solid #08734b;
  outline-offset: 3px;
}

.metric-actions {
      display: flex;
      justify-content: flex-end;
    }

    @media (max-width: 1200px) {
      .stats-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }

    @media (max-width: 600px) {
      .stats-grid {
        grid-template-columns: 1fr;
      }



      .metric-card {
        padding: 16px;
      }
    }
  `,
})
export class AdminDashboard {
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  private request?: Subscription;
  private activityRequest?: Subscription;

  protected readonly activityState =
    signal<ActivityState>({ status: 'unavailable' });

  private reviewRequest?: Subscription;

  protected readonly reviewState =
    signal<ReviewQueueState>({ status: 'unavailable' });

  protected readonly state = signal<DashboardState>({
    status: 'unavailable',
  });

  constructor() {
    effect(() => {
      // Existing root routing fixtures expose currentState only.
      // The real AuthService supplies a reactive session signal.
      this.auth.state?.();

      untracked(() => this.load());
    });
  }

  private isCurrent(session: AuthState): boolean {
    const current = this.auth.currentState();

    return (
      session.status === 'authenticated' &&
      current === session &&
      current.user.role === ROLES.administrator
    );
  }

  protected loadReviewQueue(): void {
    this.reviewRequest?.unsubscribe();

    const session = this.auth.currentState();

    if (!this.isCurrent(session)) {
      this.reviewState.set({ status: 'unavailable' });
      return;
    }

    const service = this.injector.get(
      AdminReportsService, null
    );

    if (!service) {
      this.reviewState.set({ status: 'unavailable' });
      return;
    }

    this.reviewState.set({ status: 'loading' });

    const query = {
      ...DEFAULT_REPORT_QUERY,
      page: 1,
      pageSize: 3,
    };

    this.reviewRequest = forkJoin({
      open: service.getReports({
        ...query,
        caseStatus: 'Open',
      }),
      reviewing: service.getReports({
        ...query,
        caseStatus: 'Reviewing',
      }),
    }).pipe(
      map(({ open, reviewing }) => {
        const reports = new Map<string, ReportSummary>();

        for (const report of [
          ...open.items,
          ...reviewing.items,
        ]) {
          if (
            report.caseStatus === 'Open' ||
            report.caseStatus === 'Reviewing'
          ) {
            reports.set(
              report.reportId.toLowerCase(),
              report
            );
          }
        }

        return [...reports.values()]
          .sort((a, b) =>
            Date.parse(b.createdAt) -
            Date.parse(a.createdAt) ||
            a.reportId.localeCompare(b.reportId)
          )
          .slice(0, 3);
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: reports => {
        if (!this.isCurrent(session)) {
          this.reviewState.set({
            status: 'unavailable',
          });
          return;
        }

        this.reviewState.set({
          status: 'success',
          reports,
        });
      },
      error: (error: unknown) => {
        if (!this.isCurrent(session)) {
          this.reviewState.set({
            status: 'unavailable',
          });
          return;
        }

        this.reviewState.set({
          status: 'error',
          error: normalizeHttpError(error),
        });
      },
    });
  }

  protected activityLabel(action: string): string {
    switch (action) {
      case 'ReportReviewStarted':
        return 'Report review started';
      case 'ReportResolved':
        return 'Report resolved';
      case 'ReportDismissed':
        return 'Report dismissed';
      case 'ProviderRejected':
        return 'Provider rejected';
      case 'ProviderChangesRequested':
        return 'Provider changes requested';
      case 'ServiceCategoryCreated':
        return 'Service category created';
      case 'ServiceCategoryUpdated':
        return 'Service category updated';
      case 'ServiceCategoryActivated':
        return 'Service category activated';
      case 'ServiceCategoryDeactivated':
        return 'Service category deactivated';
      case 'UserSuspended':
        return 'Account suspended';
      case 'UserReactivated':
        return 'Account reactivated';
      default:
        return action;
    }
  }

  protected loadActivity(): void {
    this.activityRequest?.unsubscribe();

    const session = this.auth.currentState();

    if (!this.isCurrent(session)) {
      this.activityState.set({ status: 'unavailable' });
      return;
    }

    this.activityState.set({ status: 'loading' });

    try {
      const service = this.injector.get(
        AdminAuditService, null
      );

      if (!service) {
        this.activityState.set({ status: 'unavailable' });
        return;
      }

      this.activityRequest = service.getAuditEvents({
        ...DEFAULT_AUDIT_QUERY,
        page: 1,
        pageSize: 20,
      }).pipe(
        map(page => page.items.slice(0, 3)),
        takeUntilDestroyed(this.destroyRef),
      ).subscribe({
        next: events => {
          this.activityState.set(
            this.isCurrent(session)
              ? { status: 'success', events }
              : { status: 'unavailable' }
          );
        },
        error: (error: unknown) => {
          this.activityState.set(
            this.isCurrent(session)
              ? {
                  status: 'error',
                  error: normalizeHttpError(error),
                }
              : { status: 'unavailable' }
          );
        },
      });
    } catch (error: unknown) {
      this.activityState.set(
        this.isCurrent(session)
          ? {
              status: 'error',
              error: normalizeHttpError(error),
            }
          : { status: 'unavailable' }
      );
    }
  }

  protected load(): void {
    this.activityRequest?.unsubscribe();
    this.activityState.set({ status: 'unavailable' });
    this.reviewRequest?.unsubscribe();
    this.reviewState.set({ status: 'unavailable' });
    this.request?.unsubscribe();

    const session = this.auth.currentState();

    if (
      session.status !== 'authenticated' ||
      session.user.role !== ROLES.administrator
    ) {
      this.state.set({ status: 'unavailable' });
      return;
    }

    this.state.set({ status: 'loading' });

    const service = this.injector.get(AdminDashboardService);

    this.request = service.getSummary().pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (summary) => {
        if (!this.isCurrent(session)) {
          this.state.set({ status: 'unavailable' });
          return;
        }

        this.state.set({ status: 'success', summary });
        this.loadReviewQueue();
        this.loadActivity();
      },
      error: (error: unknown) => {
        if (!this.isCurrent(session)) {
          this.state.set({ status: 'unavailable' });
          return;
        }

        this.state.set({
          status: 'error',
          error: normalizeHttpError(error),
        });
      },
    });
  }
}