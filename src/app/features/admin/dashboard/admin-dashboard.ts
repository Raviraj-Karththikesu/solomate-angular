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
import { RouterLink } from '@angular/router';

import { AdminDashboardService } from './admin-dashboard.service';
import type { DashboardSummary } from './admin-dashboard.models';

type DashboardState =
  | { status: 'unavailable' }
  | { status: 'loading' }
  | { status: 'success'; summary: DashboardSummary }
  | { status: 'error'; error: CommonHttpError };

@Component({
  selector: 'sm-admin-dashboard',
  imports: [
    EmptyState,
    ErrorState,
    LoadingIndicator,
    Button,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sm-stack">
      <header class="sm-section-header">
        <h1 class="sm-section-heading">Dashboard</h1>
        <p class="sm-secondary-text">
          System administration overview
        </p>
      </header>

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
            <section class="waiting" aria-label="Waiting for you">
              <a class="sm-card waiting-tile" routerLink="/admin/providers"
                 [class.has-work]="current.summary.pendingProviders > 0">
                <span class="waiting-count">{{ current.summary.pendingProviders }}</span>
                <span>Businesses to review</span>
              </a>
              <a class="sm-card waiting-tile" routerLink="/admin/listings"
                 [class.has-work]="current.summary.pendingListings > 0">
                <span class="waiting-count">{{ current.summary.pendingListings }}</span>
                <span>Listings to review</span>
              </a>
              <a class="sm-card waiting-tile" routerLink="/admin/reports"
                 [class.has-work]="current.summary.openReports > 0">
                <span class="waiting-count">{{ current.summary.openReports }}</span>
                <span>Open reports</span>
              </a>
              <a class="sm-card waiting-tile" routerLink="/admin/users">
                <span class="waiting-count">{{ current.summary.suspendedUsers }}</span>
                <span>Suspended accounts</span>
              </a>
            </section>

            <article class="sm-card metric-card">
              <div class="metric-header">
                <span class="metric-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24"
                    fill="none" stroke="currentColor"
                    stroke-width="1.7">
                    <circle cx="10" cy="8" r="4"/>
                    <path d="M2 22v-3a8 8 0 0 1 16 0v3"/>
                    <path d="M17 4a4 4 0 0 1 0 8M22 22v-3a7 7 0 0 0-4-6"/>
                  </svg>
                </span>
                <h2>Total Users</h2>
              </div>

              <p class="metric-value" aria-live="polite">
                {{ current.summary.totalUsers }}
              </p>

              <p class="sm-secondary-text">
                All registered user accounts
              </p>

              <div class="metric-actions">
                <button smButton="outline" (click)="load()">
                  Refresh
                </button>
              </div>
            </article>

            @if (current.summary.details; as d) {
              <h2 class="group-title">Help Me</h2>
              <div class="tiles" id="dashboard-help">
                <a class="sm-card tile" routerLink="/admin/help" [class.alert]="d.helpRequestsWaitingTooLong > 0">
                  <span class="tile-value">{{ d.activeHelpRequests }}</span>
                  <span>Active help requests</span>
                  @if (d.helpRequestsWaitingTooLong > 0) {
                    <span class="tile-note">{{ d.helpRequestsWaitingTooLong }} still without a helper after 5 min</span>
                  }
                </a>
              </div>

              <h2 class="group-title">Places</h2>
              <div class="tiles">
                <a class="sm-card tile" routerLink="/admin/places">
                  <span class="tile-value">{{ d.activePlaces }}</span><span>Active places</span>
                </a>
                <a class="sm-card tile" routerLink="/admin/places" [class.warn]="d.activePlacesWithoutPhotos > 0">
                  <span class="tile-value">{{ d.activePlacesWithoutPhotos }}</span><span>Places without photos</span>
                </a>
                <a class="sm-card tile" routerLink="/admin/places" [class.warn]="d.activePlacesWithoutInterests > 0">
                  <span class="tile-value">{{ d.activePlacesWithoutInterests }}</span><span>Places without interests</span>
                </a>
              </div>

              <h2 class="group-title">People and trips</h2>
              <div class="tiles">
                <a class="sm-card tile" routerLink="/admin/users">
                  <span class="tile-value">{{ d.travelers }}</span><span>Travelers</span>
                </a>
                <a class="sm-card tile" routerLink="/admin/providers">
                  <span class="tile-value">{{ d.serviceProviders }}</span><span>Service providers</span>
                </a>
                <div class="sm-card tile">
                  <span class="tile-value">{{ d.tripsCreatedLast7Days }}</span><span>Trips planned in the last 7 days</span>
                </div>
              </div>
            }
          }
        }
      }
    </section>
  `,
  styles: `
    .waiting {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
      gap: var(--sm-space-3);
    }

    .waiting-tile {
      display: flex;
      flex-direction: column;
      gap: var(--sm-space-1);
      color: inherit;
      text-decoration: none;
    }

    .waiting-tile:hover,
    .waiting-tile:focus-visible {
      outline: 2px solid var(--sm-action);
      outline-offset: 2px;
    }

    .waiting-count {
      font-size: var(--sm-type-h2);
      font-weight: var(--sm-weight-heading);
      font-variant-numeric: tabular-nums;
    }

    .waiting-tile.has-work .waiting-count {
      color: var(--sm-action);
    }

    .metric-card {
      max-inline-size: 38rem;
      gap: var(--sm-space-4);
    }

    .metric-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--sm-space-3);
    }

    .metric-header h2 {
      font-size: var(--sm-type-h5);
    }

    .metric-icon {
      display: grid;
      place-items: center;
      inline-size: 3rem;
      block-size: 3rem;
      background: var(--sm-secondary);
      color: var(--sm-action);
      border-radius: var(--sm-radius-control);
    }

    .metric-icon svg {
      inline-size: 1.5rem;
      block-size: 1.5rem;
    }

    .metric-value {
      font-size: var(--sm-type-h1);
      font-weight: var(--sm-weight-heading);
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }

    .metric-actions {
      display: flex;
      flex-wrap: wrap;
    }

    .group-title {
      font-size: var(--sm-type-h5);
      margin-block-start: var(--sm-space-4);
    }

    .tiles {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
      gap: var(--sm-space-3);
    }

    .tile {
      display: grid;
      gap: var(--sm-space-1, 0.25rem);
      color: inherit;
      text-decoration: none;
    }

    a.tile:hover {
      border-color: var(--sm-action);
    }

    .tile-value {
      font-size: var(--sm-type-h3, 1.75rem);
      font-weight: var(--sm-weight-heading);
      font-variant-numeric: tabular-nums;
    }

    .tile.warn {
      border-inline-start: 4px solid #c77700;
    }

    .tile.alert {
      border-inline-start: 4px solid #b3261e;
    }

    .tile-note {
      color: #b3261e;
      font-size: 0.85rem;
    }
  `,
})
export class AdminDashboard {
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  private request?: Subscription;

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