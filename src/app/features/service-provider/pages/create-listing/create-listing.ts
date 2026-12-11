import { ProviderBanner } from '../../components/provider-banner/provider-banner';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  signal
} from '@angular/core';

import { RouterLink } from '@angular/router';
import { ListingPlaceMedia } from '../../components/listing-place-media/listing-place-media';
import { forkJoin, Subscription } from 'rxjs';

import { API_CONFIG } from '../../../../core/config/api.config';
import { ROLES, type AuthState } from '../../../../core/models/auth.models';
import { AuthService } from '../../../../core/services/auth.service';

import { ProviderProfileService } from '../../services/provider-profile.service';
import { ProviderCategoryService } from '../../services/provider-category.service';
import { ProviderListingService } from '../../services/provider-listing.service';

import {
  validProfile,
  validCategories,
  validListing
} from '../../services/listing-record.loader';

import {
  validateCreateListing
} from '../../services/listing-create.validation';

import type {
  ProviderProfile,
  ProviderProfileStatus
} from '../../models/provider-profile.model';

import type {
  CreateProviderListingRequest,
  ProviderListing
} from '../../models/provider-listing.model';

import type {
  ServiceCategory
} from '../../models/service-category.model';

type EligibilityView =
  | { kind: 'unavailable' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | {
      kind: 'ready';
      profile: ProviderProfile;
      categories: readonly ServiceCategory[];
    };

type SaveView =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'error'; message: string }
  | { kind: 'blocked'; message: string }
  | { kind: 'saved'; listing: ProviderListing };

function emptyDraft() {

  return {
    title: '',
    listingType: '',
    description: '',
    locationLabel: '',
    priceMin: '',
    priceMax: '',
    currencyCode: ''
  };

}

type DraftFields = ReturnType<typeof emptyDraft>;

function parsePrice(raw: string): number | null {

  const value = raw.trim();

  if (!value) {
    return null;
  }

  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) {
    return Number.NaN;
  }

  const number = Number(value);

  const [whole, fraction = ''] = value.split('.');

  const normalized =
    `${whole.replace(/^0+(?=\d)/, '')}.${fraction.padEnd(2, '0')}`;

  if (
    !Number.isFinite(number) ||
    number >= 2 ** 46 ||
    number.toFixed(2) !== normalized
  ) {
    return Number.NaN;
  }

  return number;
}

function errorStatus(error: unknown): unknown {

  return typeof error === 'object' &&
    error !== null &&
    'status' in error
      ? error.status
      : null;
}

function activeProvider(session: AuthState | undefined): boolean {

  return !!session &&
    session.status === 'authenticated' &&
    session.user.role === ROLES.provider &&
    Math.min(
      session.accessTokenExpiresAt,
      session.refreshTokenExpiresAt
    ) > Date.now();

}

@Component({
  selector: 'app-create-listing',
  standalone: true,
  imports: [RouterLink, ProviderBanner, ListingPlaceMedia],
  templateUrl: './create-listing.html',
  styleUrl: './create-listing.scss'
})
export class CreateListing {

  readonly categories =
    input<readonly ServiceCategory[] | null>(null);

  readonly profileStatus =
    input<ProviderProfileStatus | null>(null);

  private readonly config = inject(API_CONFIG);

  private readonly auth = this.config.baseUrl
    ? inject(AuthService)
    : null;

  private readonly profiles = this.auth
    ? inject(ProviderProfileService)
    : null;

  private readonly catalogue = this.auth
    ? inject(ProviderCategoryService)
    : null;

  private readonly listings = this.auth
    ? inject(ProviderListingService)
    : null;

  private readonly result = signal<{
    session: AuthState;
    view: EligibilityView;
  } | null>(null);

  private saveSubscription: Subscription | null = null;

  readonly selectedCategoryId = signal('');
  readonly draft = signal(emptyDraft());
  readonly detailsStage = signal(false);
  readonly saveView = signal<SaveView>({ kind: 'idle' });

  readonly eligibility = computed<EligibilityView>(() => {

    const result = this.result();

    return result &&
      result.session === this.auth?.state()
        ? result.view
        : { kind: 'unavailable' };

  });

  readonly displayProfileStatus = computed(() => {

    if (!this.config.baseUrl) {
      return this.profileStatus();
    }

    const view = this.eligibility();

    return view.kind === 'ready'
      ? view.profile.status
      : null;

  });

  readonly displayCategories = computed(() => {

    if (!this.config.baseUrl) {
      return this.categories();
    }

    const view = this.eligibility();

    return view.kind === 'ready'
      ? view.categories
      : null;

  });

  readonly activeCategories = computed(() =>
    (this.displayCategories() ?? [])
      .filter(category => category.isActive)
  );

  readonly canCreate = computed(() =>
    this.displayProfileStatus() === 'Approved'
  );

  readonly selectedCategory = computed(() => {

    if (!this.canCreate()) {
      return null;
    }

    return this.activeCategories().find(
      category =>
        category.categoryId === this.selectedCategoryId()
    ) ?? null;

  });

  readonly liveEligible = computed(() =>
    !!this.config.baseUrl &&
    this.eligibility().kind === 'ready' &&
    this.canCreate()
  );

  readonly locked = computed(() =>
    ['saving', 'saved', 'blocked']
      .includes(this.saveView().kind)
  );

  readonly body = computed<CreateProviderListingRequest>(() => {

    const fields = this.draft();

    return {
      categoryId: this.selectedCategoryId(),
      title: fields.title.trim(),
      listingType: fields.listingType.trim(),
      description: fields.description.trim() || null,
      locationLabel: fields.locationLabel.trim() || null,
      priceMin: parsePrice(fields.priceMin),
      priceMax: parsePrice(fields.priceMax),
      currencyCode: fields.currencyCode.trim() || null
    };

  });

  readonly validationErrors = computed(() =>
    validateCreateListing(this.body())
  );

  readonly canSave = computed(() =>
    this.liveEligible() &&
    this.detailsStage() &&
    !!this.selectedCategory() &&
    !this.locked() &&
    this.validationErrors().length === 0
  );

  readonly savedListing = computed(() => {

    const state = this.saveView();

    return this.liveEligible() &&
      state.kind === 'saved'
        ? state.listing
        : null;

  });

  readonly notice = computed(() => {

    const eligibility = this.eligibility();
    const save = this.saveView();

    if (eligibility.kind === 'loading') {
      return 'Loading business eligibility and categories...';
    }

    if (eligibility.kind === 'error') {
      return eligibility.message;
    }

    if (!this.liveEligible()) {
      return 'Draft creation requires authenticated business approval and active category data.';
    }

    switch (save.kind) {

      case 'saving':
        return 'Saving your draft. Do not submit again.';

      case 'saved':
        return 'Your listing draft has been created successfully.';

      case 'error':
      case 'blocked':
        return save.message;

      default:
        return 'Only draft creation is available. Review submission remains unavailable.';

    }

  });

  constructor() {

    const auth = this.auth;
    const profiles = this.profiles;
    const catalogue = this.catalogue;

    if (!auth || !profiles || !catalogue) {
      return;
    }

    effect(onCleanup => {

      const session = auth.state();

      this.result.set(null);
      this.selectedCategoryId.set('');
      this.detailsStage.set(false);
      this.draft.set(emptyDraft());
      this.saveView.set({ kind: 'idle' });

      if (!activeProvider(session)) {
        return;
      }

      this.result.set({
        session,
        view: { kind: 'loading' }
      });

      const subscription = forkJoin({

        profile: profiles.getOwnProfile(),
        categories: catalogue.getActiveCategories()

      }).subscribe({

        next: data => {

          if (auth.state() !== session) {
            return;
          }

          this.result.set({

            session,

            view:
              validProfile(data.profile) &&
              validCategories(data.categories)
                ? { kind: 'ready', ...data }
                : {
                    kind: 'error',
                    message: 'Invalid business eligibility response.'
                  }

          });

        },

        error: (error: unknown) => {

          if (auth.state() !== session) {
            return;
          }

          const status = errorStatus(error);

          this.result.set({

            session,

            view: {

              kind: 'error',

              message: status === 403
                ? 'You do not have access to listing creation.'
                : 'Business eligibility could not be verified.'

            }

          });

        }

      });

      onCleanup(() => {

        subscription.unsubscribe();

        this.saveSubscription?.unsubscribe();

        this.saveSubscription = null;

      });

    });

  }

  selectCategory(categoryId: string): void {

    if (
      !this.canCreate() ||
      this.detailsStage() ||
      this.locked()
    ) {
      return;
    }

    if (this.activeCategories().some(
      category => category.categoryId === categoryId
    )) {
      this.selectedCategoryId.set(categoryId);
    }

  }

  continueToDetails(): void {

    if (
      this.liveEligible() &&
      this.selectedCategory() &&
      !this.locked()
    ) {
      this.detailsStage.set(true);
    }

  }

  backToCategory(): void {

    if (!this.locked()) {
      this.detailsStage.set(false);
    }

  }

  updateDraft(
    field: keyof DraftFields,
    value: string
  ): void {

    if (
      !this.liveEligible() ||
      !this.detailsStage() ||
      this.locked()
    ) {
      return;
    }

    this.draft.update(current => ({
      ...current,
      [field]: value
    }));

    if (this.saveView().kind === 'error') {
      this.saveView.set({ kind: 'idle' });
    }

  }

  /** The place or photos changed: keep the newer listing version for the next change. */
  onPlaceMediaChanged(updated: ProviderListing): void {
    if (this.saveView().kind === 'saved') {
      this.saveView.set({ kind: 'saved', listing: updated });
    }
  }

  saveDraft(): void {

    const session = this.auth?.state();
    const eligibility = this.eligibility();

    if (
      !this.listings ||
      !activeProvider(session) ||
      eligibility.kind !== 'ready' ||
      eligibility.profile.status !== 'Approved' ||
      !this.canSave()
    ) {
      return;
    }

    const body = this.body();

    if (
      validateCreateListing(body).length > 0 ||
      !eligibility.categories.some(category =>
        category.isActive &&
        category.categoryId === body.categoryId
      )
    ) {
      return;
    }

    // Lock synchronously before the POST is subscribed.
    this.saveView.set({ kind: 'saving' });

    this.saveSubscription =
      this.listings.createDraft(body).subscribe({

        next: listing => {

          if (
            this.auth?.state() !== session ||
            !activeProvider(this.auth?.state())
          ) {
            return;
          }

          if (
            !validListing(listing) ||
            listing.status !== 'Draft' ||
            listing.providerId.toLowerCase() !==
              eligibility.profile.providerId.toLowerCase() ||
            listing.categoryId.toLowerCase() !==
              body.categoryId.toLowerCase() ||
            listing.title !== body.title ||
            listing.listingType !== body.listingType ||
            listing.description !== (body.description ?? null) ||
            listing.locationLabel !== (body.locationLabel ?? null) ||
            listing.priceMin !== (body.priceMin ?? null) ||
            listing.priceMax !== (body.priceMax ?? null) ||
            listing.currencyCode !== (body.currencyCode ?? null)
          ) {

            this.saveView.set({

              kind: 'blocked',

              message:
                'Creation could not be confirmed. Check My Listings before attempting another draft.'

            });

            return;
          }

          this.saveView.set({
            kind: 'saved',
            listing
          });

          this.draft.set(emptyDraft());

        },

        error: (error: unknown) => {

          if (this.auth?.state() !== session) {
            return;
          }

          const status = errorStatus(error);

          if (status === 400) {

            this.saveView.set({
              kind: 'error',
              message:
                'The listing was rejected by validation. Review your details.'
            });

            return;
          }

          this.saveView.set({

            kind: 'blocked',

            message: status === 409
              ? 'Business or listing eligibility changed. Check My Listings before continuing.'
              : status === 401 || status === 403
                ? 'You are not authorized to create this draft. Check your session and My Listings.'
                : 'Creation could not be confirmed. Check My Listings before attempting another draft.'

          });

        }

      });

  }

}
