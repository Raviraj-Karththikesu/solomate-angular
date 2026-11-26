import { ProviderBanner } from '../../components/provider-banner/provider-banner';
import { forkJoin } from 'rxjs';
import { API_CONFIG } from '../../../../core/config/api.config';
import { ROLES, type AuthState } from '../../../../core/models/auth.models';
import { AuthService } from '../../../../core/services/auth.service';
import { Pagination } from '../../../../shared/components/pagination/pagination';

import { ProviderListingService } from '../../services/provider-listing.service';
import { ProviderCategoryService } from '../../services/provider-category.service';
import { ProviderDashboardService } from '../../services/provider-dashboard.service';

import type { ProviderListingPage } from '../../models/provider-listing.model';
import type { ServiceCategory } from '../../models/service-category.model';
import type { ProviderDashboardSummary } from '../../models/provider-dashboard.model';

import { RouterLink } from '@angular/router';
import {
  Component,
  effect,
  inject,
  computed,
  input,
  signal
} from '@angular/core';

import { DatePipe } from '@angular/common';

type ListingStatus =
  | 'Draft'
  | 'PendingReview'
  | 'Published'
  | 'ChangesRequested'
  | 'Rejected'
  | 'Unpublished'
  | 'Archived';

interface ListingRow {
  listingId: string;
  categoryId: string;
  title: string;
  status: ListingStatus;
  updatedAt: string;
}

interface ListingCategory {
  categoryId: string;
  name: string;
}

interface ListingSummary {
  totalListings: number;
  publishedListings: number;
  pendingReviewListings: number;
  draftListings: number;
  changesRequestedListings: number;
}

type ListingRequest = {
  session: AuthState;
  page: number;
  size: number;
};

type ListingView =
  | { kind: 'unavailable' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | {
      kind: 'ready';
      page: ProviderListingPage;
      categories: readonly ServiceCategory[];
      summary: ProviderDashboardSummary;
    };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value);
}

function guid(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) &&
    value !== '00000000-0000-0000-0000-000000000000';
}

function count(value: unknown): value is number {
  return typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= 2147483647;
}

function validSummary(value: unknown): value is ProviderDashboardSummary {

  return record(value) &&
    guid(value['providerId']) &&
    typeof value['businessName'] === 'string' &&
    [
      'Draft', 'PendingReview', 'Approved',
      'ChangesRequested', 'Rejected', 'Suspended'
    ].includes(String(value['profileStatus'])) &&
    [
      'totalListings',
      'publishedListings',
      'pendingReviewListings',
      'draftListings',
      'changesRequestedListings',
      'rejectedListings',
      'archivedListings',
      'unpublishedListings'
    ].every(key => count(value[key]));
}

function validCategories(value: unknown): value is readonly ServiceCategory[] {

  return Array.isArray(value) &&
    value.every(item =>
      record(item) &&
      guid(item['categoryId']) &&
      typeof item['name'] === 'string' &&
      typeof item['slug'] === 'string' &&
      item['isActive'] === true
    ) &&
    new Set(value.map(item =>
      item.categoryId.toLowerCase()
    )).size === value.length;
}

function validPage(
  value: unknown,
  request: ListingRequest,
  owner: string
): value is ProviderListingPage {

  if (
    !record(value) ||
    value['page'] !== request.page ||
    value['pageSize'] !== request.size ||
    !count(value['totalCount']) ||
    !Array.isArray(value['items'])
  ) {
    return false;
  }

  const items = value['items'];

  const expected = Math.min(
    request.size,
    Math.max(
      0,
      value['totalCount'] -
        (request.page - 1) * request.size
    )
  );

  return items.length === expected &&
    items.every(item =>

      record(item) &&

      guid(item['listingId']) &&

      guid(item['providerId']) &&

      item['providerId'].toLowerCase() === owner.toLowerCase() &&

      guid(item['categoryId']) &&

      typeof item['title'] === 'string' &&

      typeof item['listingType'] === 'string' &&

      [
        'Draft', 'PendingReview', 'Published',
        'ChangesRequested', 'Rejected',
        'Unpublished', 'Archived'
      ].includes(String(item['status'])) &&

      typeof item['updatedAt'] === 'string' &&

      Number.isFinite(Date.parse(item['updatedAt']))

    ) &&

    new Set(items.map(item =>
      item.listingId.toLowerCase()
    )).size === items.length;
}

function safeListingError(error: unknown): string {

  const status = record(error)
    ? error['status']
    : null;

  switch (status) {

    case 401:
      return 'Authentication is required.';

    case 403:
      return 'You do not have access to listing information.';

    case 404:
      return 'Required business information is unavailable.';

    case 0:
    case 503:
      return 'The listing service is temporarily unavailable.';

    default:
      return 'Listing information could not be loaded.';
  }
}

@Component({
  selector: 'app-my-listings',
  standalone: true,
  imports: [DatePipe, RouterLink, Pagination, ProviderBanner],
  templateUrl: './my-listings.html',
  styleUrl: './my-listings.scss'
})
export class MyListings {

  readonly listings =
    input<readonly ListingRow[] | null>(null);

  readonly categories =
    input<readonly ListingCategory[]>([]);

  readonly summary =
    input<ListingSummary | null>(null);

  readonly search = signal('');
  readonly category = signal('');
  readonly status = signal('');

  private readonly config = inject(API_CONFIG);

  private readonly auth = this.config.baseUrl
    ? inject(AuthService)
    : null;

  private readonly listingService = this.auth
    ? inject(ProviderListingService)
    : null;

  private readonly categoryService = this.auth
    ? inject(ProviderCategoryService)
    : null;

  private readonly dashboardService = this.auth
    ? inject(ProviderDashboardService)
    : null;

  private readonly selection =
    signal<ListingRequest | null>(null);

  private readonly request = computed<ListingRequest | null>(() => {

    const session = this.auth?.state();

    if (
      !session ||
      session.status !== 'authenticated' ||
      session.user.role !== ROLES.provider ||
      Math.min(
        session.accessTokenExpiresAt,
        session.refreshTokenExpiresAt
      ) <= Date.now()
    ) {
      return null;
    }

    const selection = this.selection();

    return selection?.session === session
      ? selection
      : { session, page: 1, size: 20 };

  });

  private readonly result = signal<{
    request: ListingRequest;
    view: ListingView;
  } | null>(null);

  readonly view = computed<ListingView>(() => {

    const request = this.request();
    const result = this.result();

    return request && result?.request === request
      ? result.view
      : { kind: 'unavailable' };

  });

  readonly loadedPage = computed(() => {

    const view = this.view();

    return view.kind === 'ready'
      ? view.page
      : null;

  });

  readonly displayListings = computed(() => {

    if (!this.config.baseUrl) {
      return this.listings();
    }

    return this.loadedPage()?.items ?? null;

  });

  readonly displayCategories = computed(() => {

    if (!this.config.baseUrl) {
      return this.categories();
    }

    const view = this.view();

    return view.kind === 'ready'
      ? view.categories
      : [];

  });

  readonly displaySummary = computed(() => {

    if (!this.config.baseUrl) {
      return this.summary();
    }

    const view = this.view();

    return view.kind === 'ready'
      ? view.summary
      : null;

  });

  readonly pageSizes = [10, 20, 50];

  readonly listingHeading = computed(() => {

    switch (this.view().kind) {

      case 'loading':
        return 'Loading listings';

      case 'error':
        return 'Unable to load listings';

      default:
        return 'Listings unavailable';
    }

  });

  readonly listingNotice = computed(() => {

    const view = this.view();

    switch (view.kind) {

      case 'loading':
        return 'Loading your listing information...';

      case 'error':
        return view.message;

      default:
        return 'Your listings will appear here when authenticated integration is available.';
    }

  });

  constructor() {

    const auth = this.auth;
    const listings = this.listingService;
    const categories = this.categoryService;
    const dashboard = this.dashboardService;

    if (!auth || !listings || !categories || !dashboard) {
      return;
    }

    let previousSession: AuthState | null = null;

    effect(onCleanup => {

      const session = auth.state();
      const request = this.request();

      if (previousSession !== session) {
        this.clearFilters();
        previousSession = session;
      }

      this.result.set(null);

      if (!request) {
        return;
      }

      this.result.set({
        request,
        view: { kind: 'loading' }
      });

      const subscription = forkJoin({

        page: listings.getOwnListings(
          request.page,
          request.size
        ),

        categories: categories.getActiveCategories(),

        summary: dashboard.getOwnSummary()

      }).subscribe({

        next: data => {

          if (
            auth.state() !== session ||
            this.request() !== request
          ) {
            return;
          }

          if (
            !validSummary(data.summary) ||
            !validCategories(data.categories) ||
            !validPage(
              data.page,
              request,
              data.summary.providerId
            )
          ) {

            this.result.set({
              request,
              view: {
                kind: 'error',
                message: 'Invalid listing response.'
              }
            });

            return;
          }

          const lastPage = Math.max(
            1,
            Math.ceil(
              data.page.totalCount / request.size
            )
          );

          // Recover when the total decreases between requests.
          if (request.page > lastPage) {

            this.selection.set({
              session,
              page: lastPage,
              size: request.size
            });

            return;
          }

          this.result.set({
            request,
            view: {
              kind: 'ready',
              page: data.page,
              categories: data.categories,
              summary: data.summary
            }
          });

        },

        error: (error: unknown) => {

          if (
            auth.state() !== session ||
            this.request() !== request
          ) {
            return;
          }

          this.result.set({
            request,
            view: {
              kind: 'error',
              message: safeListingError(error)
            }
          });

        }

      });

      onCleanup(() => subscription.unsubscribe());

    });

  }

  goToPage(page: number): void {

    const request = this.request();
    const loaded = this.loadedPage();

    if (
      !request ||
      !loaded ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > Math.ceil(loaded.totalCount / request.size) ||
      page === request.page
    ) {
      return;
    }

    this.selection.set({
      ...request,
      page
    });

  }

  changePageSize(size: number): void {

    const request = this.request();

    if (
      !request ||
      !this.loadedPage() ||
      !this.pageSizes.includes(size) ||
      size === request.size
    ) {
      return;
    }

    this.selection.set({
      ...request,
      page: 1,
      size
    });

  }

  readonly statusLabels: Record<ListingStatus, string> = {
    Draft: 'Draft',
    PendingReview: 'Pending review',
    Published: 'Published',
    ChangesRequested: 'Changes requested',
    Rejected: 'Rejected',
    Unpublished: 'Unpublished',
    Archived: 'Archived'
  };

  readonly statusOptions = Object.entries(
    this.statusLabels
  );

  readonly statistics = computed(() => {
    const data = this.displaySummary();

    return [
      {
        label: 'Total listings',
        value: data?.totalListings ?? null,
        tone: 'sage',
        icon: 'M12 3L21 8L12 13L3 8Z M3 12L12 17L21 12 M3 16L12 21L21 16'
      },
      {
        label: 'Published',
        value: data?.publishedListings ?? null,
        tone: 'green',
        icon: 'M5 12L10 17L19 7'
      },
      {
        label: 'Pending review',
        value: data?.pendingReviewListings ?? null,
        tone: 'amber',
        icon: 'M12 3A9 9 0 1 0 12 21A9 9 0 1 0 12 3 M12 6V12L16 15'
      },
      {
        label: 'Drafts / corrections',
        value: data
          ? data.draftListings + data.changesRequestedListings
          : null,
        tone: 'purple',
        icon: 'M5 3H15L19 7V21H5Z M15 3V8H19 M8 12H16 M8 16H16'
      }
    ];
  });

  readonly filteredListings = computed(() => {
    const query = this.search().trim().toLowerCase();

    return (this.displayListings() ?? []).filter(item => {

      const matchesSearch =
        !query ||
        item.title.toLowerCase().includes(query) ||
        item.listingId.toLowerCase().includes(query);

      const matchesCategory =
        !this.category() ||
        item.categoryId === this.category();

      const matchesStatus =
        !this.status() ||
        item.status === this.status();

      return matchesSearch &&
        matchesCategory &&
        matchesStatus;
    });
  });

  categoryName(id: string): string {
    return this.displayCategories()
      .find(category => category.categoryId === id)
      ?.name ?? 'Unavailable';
  }

  clearFilters(): void {
    this.search.set('');
    this.category.set('');
    this.status.set('');
  }
}
