import {
  Component,
  computed,
  effect,
  inject,
  signal
} from '@angular/core';

import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import {
  API_CONFIG,
  buildApiUrl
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

import {
  ProviderListingService
} from '../../services/provider-listing.service';

import type {
  ProviderDashboardSummary
} from '../../models/provider-dashboard.model';

import type {
  ProviderListing,
  ProviderListingStatus
} from '../../models/provider-listing.model';

import type {
  ProviderNotification
} from '../notifications/notifications';

/** Rows shown in a dashboard panel. */
type PanelState<T> =
  | { kind: 'loading' }
  | { kind: 'ready'; items: readonly T[] }
  | { kind: 'error' };

const STATUS_LABELS: Record<ProviderListingStatus, string> = {
  Draft: 'Draft',
  PendingReview: 'Pending review',
  Published: 'Published',
  ChangesRequested: 'Changes requested',
  Rejected: 'Rejected',
  Unpublished: 'Unpublished',
  Archived: 'Archived'
};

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

/** Shown when the provider has no business profile yet (the dashboard returns 404). */
export const NO_BUSINESS_MESSAGE =
  'You have not set up your business yet. Set it up to start adding listings.';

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
      return NO_BUSINESS_MESSAGE;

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
  imports: [RouterLink, DatePipe],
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

  private readonly listings = this.auth
    ? inject(ProviderListingService)
    : null;

  private readonly http = this.auth
    ? inject(HttpClient)
    : null;

  /** Latest listings, loaded after the summary (null = not requested). */
  readonly recent = signal<PanelState<ProviderListing> | null>(null);

  /** Latest admin review decisions, loaded after the summary. */
  readonly updates = signal<PanelState<ProviderNotification> | null>(null);

  readonly recentItems = computed(() => {
    const state = this.recent();
    return state?.kind === 'ready' ? state.items : [];
  });

  readonly updateItems = computed(() => {
    const state = this.updates();
    return state?.kind === 'ready' ? state.items : [];
  });

  readonly quickActions = [
    { label: 'Create a listing', link: '/service-provider/my-listings/create' },
    { label: 'Manage my listings', link: '/service-provider/my-listings' },
    { label: 'Business profile', link: '/service-provider/business-profile' },
    { label: 'Review notifications', link: '/service-provider/notifications' }
  ] as const;

  statusLabel(status: ProviderListingStatus): string {
    return STATUS_LABELS[status] ?? status;
  }

  updateTone(decision: string): 'good' | 'warn' | 'bad' {
    const d = decision.toLowerCase();
    if (d.includes('approv')) return 'good';
    if (d.includes('change')) return 'warn';
    return 'bad';
  }

  updateLink(item: ProviderNotification): string {
    return item.kind === 'listing'
      ? `/service-provider/my-listings/${item.targetId}`
      : '/service-provider/business-profile';
  }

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

  /** A signed-in provider without a business yet: point them to Business setup. */
  readonly needsSetup = computed(() => {
    const view = this.view();
    return view.kind === 'error' && view.message === NO_BUSINESS_MESSAGE;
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
        return '';

      case 'error':
        return view.message;

      default:
        return 'Sign in as a service provider to see your dashboard.';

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
      this.recent.set(null);
      this.updates.set(null);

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

      const subscription = new Subscription();

      subscription.add(
        service.getOwnSummary().subscribe({

          next: summary => {

            if (auth.state() !== session) {
              return;
            }

            const valid = validSummary(summary);

            this.result.set({
              session,
              view: valid
                ? { kind: 'ready', summary }
                : {
                    kind: 'error',
                    message: 'Invalid dashboard response.'
                  }
            });

            if (valid) {
              this.loadPanels(subscription);
            }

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

        })
      );

      onCleanup(() => subscription.unsubscribe());

    });

  }

  /** Recent listings and review updates; cancelled with the session. */
  private loadPanels(subscription: Subscription): void {

    const listings = this.listings;
    const http = this.http;

    if (!listings || !http) {
      return;
    }

    this.recent.set({ kind: 'loading' });
    subscription.add(
      listings.getOwnListings(1, 20).subscribe({
        next: page => this.recent.set({
          kind: 'ready',
          items: Array.isArray(page?.items)
            ? [...page.items]
                .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
                .slice(0, 5)
            : []
        }),
        error: () => this.recent.set({ kind: 'error' })
      })
    );

    let url: string;
    try {
      url = buildApiUrl(this.config, 'v1', 'provider', 'notifications');
    } catch {
      this.updates.set({ kind: 'error' });
      return;
    }

    this.updates.set({ kind: 'loading' });
    subscription.add(
      http.get<readonly ProviderNotification[]>(url).subscribe({
        next: items => this.updates.set({
          kind: 'ready',
          items: Array.isArray(items) ? items.slice(0, 4) : []
        }),
        error: () => this.updates.set({ kind: 'error' })
      })
    );
  }
}
