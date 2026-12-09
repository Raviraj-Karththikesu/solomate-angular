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
  viewChild,
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { toSignal } from '@angular/core/rxjs-interop';

import type { Subscription } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { ROLES, type AuthState } from '../../../core/models/auth.models';

import {
  normalizeHttpError,
  type CommonHttpError,
} from '../../../core/services/http-error';

import { Button } from '../../../shared/directives/button';
import { EmptyState } from '../../../shared/components/empty-state/empty-state';
import { ErrorState } from '../../../shared/components/error-state/error-state';
import { LoadingIndicator } from '../../../shared/components/loading-indicator/loading-indicator';
import { StatusBadge } from '../../../shared/components/status-badge/status-badge';
import { ConfirmationDialog } from '../../../shared/components/confirmation-dialog/confirmation-dialog';

import {
  canReactivateTraveler,
  canSuspendTraveler,
  isValidUserId,
  type AdminUserDetail,
} from './admin-users.models';

import { AdminUsersService } from './admin-users.service';

type DetailState =
  | { status: 'unavailable' }
  | { status: 'loading' }
  | { status: 'success'; user: AdminUserDetail }
  | { status: 'error'; error: CommonHttpError };

interface SuspensionConfirmation {
  readonly user: AdminUserDetail;
  readonly reason: string;
  readonly session: AuthState;
  readonly routeId: string;
}

@Component({
  selector: 'sm-admin-user-details',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    Button,
    EmptyState,
    ErrorState,
    LoadingIndicator,
    StatusBadge,
    ConfirmationDialog,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-user-details.html',
  styleUrl: './admin-user-details.scss',
})
export class AdminUserDetails {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });

  private readonly dialog = viewChild(ConfirmationDialog);

  private detailRequest?: Subscription;
  private mutationRequest?: Subscription;
  private confirmation?: SuspensionConfirmation;
  private loadedSession?: AuthState;

  protected readonly state = signal<DetailState>({
    status: 'unavailable',
  });

  protected readonly pending = signal(false);
  protected readonly outcome = signal('');
  protected readonly mutationError = signal<CommonHttpError | null>(null);

  /** Whether the open confirmation reactivates (rather than suspends). */
  protected readonly dialogReactivates = signal(false);

  protected reason = '';

  constructor() {
    effect(() => {
      this.auth.state?.();
      this.params();

      untracked(() => {
        this.clearContext();
        this.load();
      });
    });
  }

  private clearContext(): void {
    this.detailRequest?.unsubscribe();
    this.mutationRequest?.unsubscribe();

    this.dialog()?.close();

    this.confirmation = undefined;
    this.loadedSession = undefined;
    this.reason = '';

    this.pending.set(false);
    this.outcome.set('');
    this.mutationError.set(null);
    this.state.set({ status: 'unavailable' });
  }

  private isCurrent(
    session: AuthState,
    routeId: string,
  ): boolean {
    const current = this.auth.currentState();

    return (
      current === session &&
      current.status === 'authenticated' &&
      current.user.role === ROLES.administrator &&
      this.params().get('userId') === routeId
    );
  }

  protected load(): void {
    if (this.pending()) return;

    this.detailRequest?.unsubscribe();
    this.dialog()?.close();

    this.confirmation = undefined;
    this.loadedSession = undefined;
    this.reason = '';
    this.outcome.set('');
    this.mutationError.set(null);

    const session = this.auth.currentState();
    const routeId = this.params().get('userId');

    if (
      session.status !== 'authenticated' ||
      session.user.role !== ROLES.administrator ||
      !isValidUserId(routeId)
    ) {
      this.state.set({ status: 'unavailable' });
      return;
    }

    this.state.set({ status: 'loading' });

    this.detailRequest = this.injector
      .get(AdminUsersService)
      .getUserById(routeId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: user => {
          if (!this.isCurrent(session, routeId)) {
            this.clearContext();
            return;
          }

          this.loadedSession = session;
          this.state.set({ status: 'success', user });
        },
        error: (error: unknown) => {
          if (!this.isCurrent(session, routeId)) {
            this.clearContext();
            return;
          }

          this.state.set({
            status: 'error',
            error: normalizeHttpError(error),
          });
        },
      });
  }

  protected eligible(user: AdminUserDetail): boolean {
    const session = this.auth.currentState();

    return (
      session.status === 'authenticated' &&
      session.user.role === ROLES.administrator &&
      session === this.loadedSession &&
      this.params().get('userId')?.toLowerCase() ===
        user.userId.toLowerCase() &&
      !this.pending() &&
      this.mutationError() === null &&
      (canSuspendTraveler(user, session.user.userId) ||
        canReactivateTraveler(user, session.user.userId))
    );
  }

  /** True when the page offers to give a suspended traveler access again. */
  protected reactivating(user: AdminUserDetail): boolean {
    return user.isActive === false;
  }

  protected validReason(): boolean {
    return this.reason.trim().length > 0 &&
      this.reason.length <= 1000;
  }

  protected openConfirmation(): void {
    const current = this.state();
    const routeId = this.params().get('userId');
    const session = this.auth.currentState();

    if (
      current.status !== 'success' ||
      !routeId ||
      !this.eligible(current.user) ||
      !this.validReason() ||
      this.confirmation
    ) {
      return;
    }

    const dialog = this.dialog();
    if (!dialog) return;

    this.confirmation = {
      user: current.user,
      reason: this.reason.trim(),
      session,
      routeId,
    };

    this.dialogReactivates.set(!current.user.isActive);
    dialog.open();
  }

  protected cancelConfirmation(): void {
    if (this.pending()) return;
    this.confirmation = undefined;
  }

  protected confirmSuspension(): void {
    const confirmation = this.confirmation;
    const current = this.state();

    if (
      !confirmation ||
      this.pending() ||
      current.status !== 'success' ||
      current.user !== confirmation.user ||
      !this.isCurrent(
        confirmation.session,
        confirmation.routeId,
      ) ||
      !this.eligible(current.user)
    ) {
      this.confirmation = undefined;
      this.dialog()?.close();
      return;
    }

    this.confirmation = undefined;
    this.pending.set(true);
    this.outcome.set('');

    const reactivate = !confirmation.user.isActive;
    const users = this.injector.get(AdminUsersService);

    this.mutationRequest = (reactivate
      ? users.reactivateTraveler(confirmation.user, confirmation.reason)
      : users.suspendTraveler(confirmation.user, confirmation.reason))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: updated => {
          if (!this.isCurrent(
            confirmation.session,
            confirmation.routeId,
          )) {
            this.clearContext();
            return;
          }

          this.dialog()?.close();
          this.pending.set(false);
          this.reason = '';

          this.state.set({
            status: 'success',
            user: updated,
          });

          this.outcome.set(reactivate
            ? 'Account reactivated. The traveler can sign in again.'
            : 'Account suspended successfully.');
        },
        error: (error: unknown) => {
          if (!this.isCurrent(
            confirmation.session,
            confirmation.routeId,
          )) {
            this.clearContext();
            return;
          }

          this.dialog()?.close();
          this.pending.set(false);
          this.reason = '';

          // Do not trust old eligibility or versions after
          // a failed or uncertain mutation.
          this.loadedSession = undefined;
          this.mutationError.set(normalizeHttpError(error));
          this.state.set({ status: 'unavailable' });
        },
      });
  }
}