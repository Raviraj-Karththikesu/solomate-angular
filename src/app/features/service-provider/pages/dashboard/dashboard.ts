import {
  Component,
  computed,
  effect,
  inject,
  signal
} from '@angular/core';

import {
  API_CONFIG
} from '../../../../core/config/api.config';

import {
  ROLES,
  type AuthState
} from '../../../../core/models/auth.models';

import {
  AuthService
} from '../../../../core/services/auth.service';

import {
  ProviderDashboardService
} from '../../services/provider-dashboard.service';

import type {
  ProviderDashboardSummary
} from '../../models/provider-dashboard.model';

type DashboardView =
  | { kind: 'unavailable' }
  | { kind: 'loading' }
  | { kind: 'ready'; summary: ProviderDashboardSummary }
  | { kind: 'error'; message: string };

function validSummary(
  value: unknown
): value is ProviderDashboardSummary {

  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value)
  ) {
    return false;
  }

  const record = value as Record<string, unknown>;

  const statuses = [
    'Draft',
    'PendingReview',
    'Approved',
    'ChangesRequested',
    'Rejected',
    'Suspended'
  ];

  const counts = [
    'totalListings',
    'draftListings',
    'pendingReviewListings',
    'publishedListings',
    'changesRequestedListings',
    'rejectedListings',
    'archivedListings',
    'unpublishedListings'
  ];

  return (
    typeof record['providerId'] === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      .test(record['providerId']) &&
    record['providerId'] !==
      '00000000-0000-0000-0000-000000000000' &&
    typeof record['businessName'] === 'string' &&
    typeof record['profileStatus'] === 'string' &&
    statuses.includes(record['profileStatus']) &&
    counts.every(key => {
      const count = record[key];

      return (
        typeof count === 'number' &&
        Number.isSafeInteger(count) &&
        count >= 0
      );
    })
  );
}

function errorMessage(error: unknown): string {

  const status =
    typeof error === 'object' &&
    error !== null &&
    'status' in error
      ? error.status
      : null;

  switch (status) {
    case 401:
      return 'Authentication is required.';

    case 403:
      return 'You do not have access to dashboard data.';

    case 404:
      return 'Business dashboard information is unavailable.';

    case 0:
    case 503:
      return 'The dashboard service is temporarily unavailable.';

    default:
      return 'Dashboard data could not be loaded.';
  }
}

@Component({
  selector: 'app-provider-dashboard',
  standalone: true,
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss'
})
export class ProviderDashboard {

  private readonly config = inject(API_CONFIG);

  private readonly auth = this.config.baseUrl
    ? inject(AuthService)
    : null;

  private readonly service = this.auth
    ? inject(ProviderDashboardService)
    : null;

  private readonly result = signal<{
    session: AuthState;
    view: DashboardView;
  } | null>(null);

  readonly view = computed<DashboardView>(() => {

    const session = this.auth?.state();
    const result = this.result();

    return result && result.session === session
      ? result.view
      : { kind: 'unavailable' };

  });

  readonly summary = computed(() => {

    const view = this.view();

    return view.kind === 'ready'
      ? view.summary
      : null;

  });

  readonly statistics = computed(() => {

    const summary = this.summary();

    return [

      {
        label: 'Total listings',
        icon: 'layers',
        tone: 'sage',
        value: summary?.totalListings ?? null
      },

      {
        label: 'Published',
        icon: 'check',
        tone: 'green',
        value: summary?.publishedListings ?? null
      },

      {
        label: 'Pending review',
        icon: 'clock',
        tone: 'amber',
        value: summary?.pendingReviewListings ?? null
      },

      {
        label: 'Drafts / corrections',
        icon: 'file',
        tone: 'purple',
        value: summary
          ? summary.draftListings +
            summary.changesRequestedListings
          : null
      }

    ];

  });

  readonly notice = computed(() => {

    const view = this.view();

    switch (view.kind) {

      case 'loading':
        return 'Loading your dashboard information...';

      case 'ready':
        return 'Dashboard summary loaded. Recent listing and review integration is pending.';

      case 'error':
        return view.message;

      default:
        return 'Live provider data is unavailable pending centralized authentication and backend integration.';

    }

  });

  constructor() {

    const auth = this.auth;
    const service = this.service;

    if (!auth || !service) {
      return;
    }

    effect(onCleanup => {

      const session = auth.state();

      this.result.set(null);

      if (
        session.status !== 'authenticated' ||
        session.user.role !== ROLES.provider ||
        Math.min(
          session.accessTokenExpiresAt,
          session.refreshTokenExpiresAt
        ) <= Date.now()
      ) {
        return;
      }

      this.result.set({
        session,
        view: { kind: 'loading' }
      });

      const subscription =
        service.getOwnSummary().subscribe({

          next: summary => {

            if (auth.state() !== session) {
              return;
            }

            this.result.set({
              session,
              view: validSummary(summary)
                ? { kind: 'ready', summary }
                : {
                    kind: 'error',
                    message: 'Invalid dashboard response.'
                  }
            });

          },

          error: (error: unknown) => {

            if (auth.state() !== session) {
              return;
            }

            this.result.set({
              session,
              view: {
                kind: 'error',
                message: errorMessage(error)
              }
            });

          }

        });

      onCleanup(() => subscription.unsubscribe());

    });

  }
}
