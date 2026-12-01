import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import type { Subscription } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { ROLES } from '../../../core/models/auth.models';
import {
  normalizeHttpError,
  type CommonHttpError,
} from '../../../core/services/http-error';

import { Button } from '../../../shared/directives/button';
import { EmptyState } from '../../../shared/components/empty-state/empty-state';
import { ErrorState } from '../../../shared/components/error-state/error-state';
import { LoadingIndicator } from '../../../shared/components/loading-indicator/loading-indicator';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { StatusBadge } from '../../../shared/components/status-badge/status-badge';

import {
  DEFAULT_REPORT_QUERY,
  type AdminReportPage,
  type AdminReportQuery,
  type ReportStatus,

} from './admin-reports.models';

import { AdminReportsService } from './admin-reports.service';

type ReportListState =
  | { status: 'unavailable' }
  | { status: 'loading' }
  | { status: 'success'; page: AdminReportPage }
  | { status: 'error'; error: CommonHttpError };

@Component({
  selector: 'sm-admin-reports',
  imports: [
    DatePipe,
    RouterLink,
    FormsModule,
    Button,
    EmptyState,
    ErrorState,
    LoadingIndicator,
    Pagination,
    StatusBadge,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-reports.html',
  styleUrl: './admin-reports.scss',
})
export class AdminReports {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  private readonly route = inject(ActivatedRoute, {
    optional: true,
  });

  private readonly routeParams = this.route
    ? toSignal(this.route.queryParamMap, {
        initialValue: this.route.snapshot.queryParamMap,
      })
    : signal(null);

  private request?: Subscription;
  private previousSession: unknown;
  private previousRouteKey?: string;

  protected readonly state = signal<ReportListState>({
    status: 'unavailable',
  });

  protected readonly query = signal<AdminReportQuery>({
    ...DEFAULT_REPORT_QUERY,
  });

  protected origin = '';
  protected category = '';
  protected reportStatus: ReportStatus | '' = '';
  protected sort: 'newest' | 'oldest' = 'newest';

  constructor() {
    effect(() => {
      this.auth.state?.();

      const params = this.routeParams();

      untracked(() => {
        const session = this.auth.currentState();

        const authorized =
          session.status === 'authenticated' &&
          session.user.role === ROLES.administrator;

        const origin = authorized
          ? this.validRouteText('origin', 32)
          : '';

        const category = authorized
          ? this.validRouteText('category', 80)
          : '';

        const status = authorized
          ? this.validRouteStatus()
          : '';

        const sort =
          authorized &&
          params?.getAll('sort').length === 1 &&
          params.get('sort') === 'oldest'
            ? 'oldest'
            : 'newest';

        const routeKey = JSON.stringify([
          origin,
          category,
          status,
          sort,
        ]);

        const sessionChanged =
          session !== this.previousSession;

        const routeChanged =
          routeKey !== this.previousRouteKey;

        this.previousSession = session;
        this.previousRouteKey = routeKey;

        if (!sessionChanged && !routeChanged) {
          return;
        }

        const current = this.query();

        const matchesCurrent =
          (current.origin || '') === origin &&
          (current.category || '') === category &&
          (current.caseStatus || '') === status &&
          current.sort === sort;

        if (
          !sessionChanged &&
          authorized &&
          matchesCurrent
        ) {
          return;
        }

        this.origin = origin;
        this.category = category;
        this.reportStatus = status;
        this.sort = sort;

        this.query.set({
          ...DEFAULT_REPORT_QUERY,
          ...(origin ? { origin } : {}),
          ...(category ? { category } : {}),
          ...(status ? { caseStatus: status } : {}),
          sort,
        });

        this.load();
      });
    });
  }

  private validRouteText(
    name: string,
    maxLength: number,
  ): string {
    const values =
      this.routeParams()?.getAll(name) ?? [];

    if (values.length !== 1) return '';

    const value = values[0].trim();

    return value.length <= maxLength
      ? value
      : '';
  }

  private validRouteStatus(): ReportStatus | '' {
    const values =
      this.routeParams()?.getAll('caseStatus') ?? [];

    if (values.length !== 1) return '';

    switch (values[0]) {
      case 'Open':
      case 'Reviewing':
      case 'Resolved':
      case 'Dismissed':
        return values[0];
      default:
        return '';
    }
  }

  protected applyFilters(): void {
    this.origin = this.origin.trim();
    this.category = this.category.trim();

    if (
      this.origin.length > 32 ||
      this.category.length > 80
    ) {
      return;
    }

    this.query.update(current => ({
      ...current,
      origin: this.origin || undefined,
      category: this.category || undefined,
      caseStatus: this.reportStatus || undefined,
      sort: this.sort,
      page: 1,
    }));

    this.load();
    this.syncFilterUrl();
  }

  protected resetFilters(): void {
    this.origin = '';
    this.category = '';
    this.reportStatus = '';
    this.sort = 'newest';

    this.query.set({ ...DEFAULT_REPORT_QUERY });
    this.load();
    this.syncFilterUrl();
  }

  private syncFilterUrl(): void {
    const session = this.auth.currentState();

    if (
      session.status !== 'authenticated' ||
      session.user.role !== ROLES.administrator ||
      !this.route
    ) {
      return;
    }

    const desired: Record<string, string | null> = {
      origin: this.origin || null,
      category: this.category || null,
      caseStatus: this.reportStatus || null,
      sort: this.sort === 'oldest' ? 'oldest' : null,
    };

    const params = this.routeParams();

    const changes: Record<string, string | null> = {};

    for (const [key, value] of Object.entries(desired)) {
      const current = params?.getAll(key) ?? [];

      const matches = value === null
        ? current.length === 0
        : current.length === 1 && current[0] === value;

      if (!matches) {
        changes[key] = value;
      }
    }

    if (Object.keys(changes).length === 0) return;

    if (!this.router.navigated && !params?.keys.length) {
      return;
    }

    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: changes,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    }).catch(() => {
      console.warn('Report filter URL synchronization failed.');
    });
  }
  protected changePage(page: number): void {
    if (!Number.isSafeInteger(page) || page < 1) return;

    this.query.update(current => ({
      ...current,
      page,
    }));

    this.load();
  }

  protected changePageSize(pageSize: number): void {
    if (![10, 20, 50, 100].includes(pageSize)) return;

    this.query.update(current => ({
      ...current,
      page: 1,
      pageSize,
    }));

    this.load();
  }

  protected statusLabel(status: ReportStatus): string {
    return status;
  }

  protected load(): void {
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

    this.request = this.injector
      .get(AdminReportsService)
      .getReports(this.query())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: page => {
          if (this.auth.currentState() !== session) {
            this.state.set({ status: 'unavailable' });
            return;
          }

          this.state.set({
            status: 'success',
            page,
          });
        },
        error: (error: unknown) => {
          if (this.auth.currentState() !== session) {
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