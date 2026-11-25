import { RouterLink } from '@angular/router';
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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
  DEFAULT_USER_QUERY,
  type AdminUserPage,
  type AdminUserQuery,
  type AdminUserRole,
  type UserSort,
} from './admin-users.models';

import { AdminUsersService } from './admin-users.service';

type UserListState =
  | { status: 'unavailable' }
  | { status: 'loading' }
  | { status: 'success'; page: AdminUserPage }
  | { status: 'error'; error: CommonHttpError };

@Component({
  selector: 'sm-admin-users',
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
  templateUrl: './admin-users.html',
  styleUrl: './admin-users.scss',
})
export class AdminUsers {
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  private request?: Subscription;

  protected readonly state = signal<UserListState>({
    status: 'unavailable',
  });

  protected readonly query = signal<AdminUserQuery>({
    ...DEFAULT_USER_QUERY,
  });

  protected search = '';
  protected role: AdminUserRole | '' = '';
  protected accountStatus = '';
  protected sort: UserSort = 'newest';

  constructor() {
    effect(() => {
      this.auth.state?.();

      untracked(() => {
        this.search = '';
        this.role = '';
        this.accountStatus = '';
        this.sort = 'newest';

        this.query.set({ ...DEFAULT_USER_QUERY });
        this.load();
      });
    });
  }

  protected applyFilters(): void {
    this.query.update(current => ({
      ...current,
      search: this.search.trim() || undefined,
      role: this.role || undefined,
      isActive:
        this.accountStatus === 'active' ? true :
        this.accountStatus === 'inactive' ? false :
        undefined,
      sort: this.sort,
      page: 1,
    }));

    this.load();
  }

  protected resetFilters(): void {
    this.search = '';
    this.role = '';
    this.accountStatus = '';
    this.sort = 'newest';

    this.query.set({ ...DEFAULT_USER_QUERY });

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

  protected roleLabel(role: AdminUserRole): string {
    switch (role) {
      case 'SystemAdministrator':
        return 'System Administrator';
      case 'ServiceProvider':
        return 'Service Provider';
      default:
        return 'Traveler';
    }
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
      .get(AdminUsersService)
      .getUsers(this.query())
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