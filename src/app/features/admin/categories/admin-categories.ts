import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, DestroyRef,
  Injector, effect, inject, signal, untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Subscription } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { ROLES } from '../../../core/models/auth.models';
import {
  normalizeHttpError, type CommonHttpError,
} from '../../../core/services/http-error';

import { Button } from '../../../shared/directives/button';
import { EmptyState } from '../../../shared/components/empty-state/empty-state';
import { ErrorState } from '../../../shared/components/error-state/error-state';
import { LoadingIndicator } from '../../../shared/components/loading-indicator/loading-indicator';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { StatusBadge } from '../../../shared/components/status-badge/status-badge';

import {
  DEFAULT_CATEGORY_QUERY,
  type AdminCategoryPage,
  type AdminCategoryQuery,
} from './admin-categories.models';

import { AdminCategoriesService } from './admin-categories.service';

type CategoryListState =
  | { status: 'unavailable' }
  | { status: 'loading' }
  | { status: 'success'; page: AdminCategoryPage }
  | { status: 'error'; error: CommonHttpError };

@Component({
  selector: 'sm-admin-categories',
  imports: [
    DatePipe, FormsModule, Button, RouterLink,
    EmptyState, ErrorState, LoadingIndicator,
    Pagination, StatusBadge,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-categories.html',
  styleUrl: './admin-categories.scss',
})
export class AdminCategories {
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  private request?: Subscription;

  protected readonly state = signal<CategoryListState>({
    status: 'unavailable',
  });

  protected readonly query = signal<AdminCategoryQuery>({
    ...DEFAULT_CATEGORY_QUERY,
  });

  protected search = '';
  protected activeFilter: '' | 'true' | 'false' = '';

  constructor() {
    effect(() => {
      this.auth.state?.();

      untracked(() => {
        this.search = '';
        this.activeFilter = '';
        this.query.set({ ...DEFAULT_CATEGORY_QUERY });
        this.load();
      });
    });
  }

  protected applyFilters(): void {
    this.query.update(current => ({
      ...current,
      search: this.search.trim() || undefined,
      isActive: this.activeFilter === ''
        ? undefined
        : this.activeFilter === 'true',
      page: 1,
    }));

    this.load();
  }

  protected resetFilters(): void {
    this.search = '';
    this.activeFilter = '';

    this.query.set({ ...DEFAULT_CATEGORY_QUERY });
    this.load();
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
      .get(AdminCategoriesService)
      .getCategories(this.query())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: page => {
          if (this.auth.currentState() !== session) {
            this.state.set({ status: 'unavailable' });
            return;
          }

          this.state.set({ status: 'success', page });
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