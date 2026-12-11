import {
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
  OnChanges,
  SimpleChanges
} from '@angular/core';

import { RouterLink } from '@angular/router';

import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';

import { Subscription } from 'rxjs';

import { AuthService } from '../../../../core/services/auth.service';
import { ROLES } from '../../../../core/models/auth.models';

import {
  createListingRecordLoader,
  validListing,
  validRecordVersion
} from '../../services/listing-record.loader';

import {
  validateUpdateListing
} from '../../services/listing-update.validation';

import {
  validDraftPrice
} from '../../services/listing-create.validation';

import {
  ProviderListingService
} from '../../services/provider-listing.service';

import type {
  ProviderProfile
} from '../../models/provider-profile.model';

import type {
  ProviderListing,
  UpdateProviderListingRequest
} from '../../models/provider-listing.model';

interface EditableListing {
  listingId: string;
  providerId: string;
  categoryId: string;
  listingType: string;
  title: string;
  description: string | null;
  locationLabel: string | null;
  priceMin: number | null;
  priceMax: number | null;
  currencyCode: string | null;
  status: string;
  version: string;
}

interface ServiceCategory {
  categoryId: string;
  name: string;
  isActive: boolean;
}

interface DraftFields {
  title: string;
  categoryId: string;
  description: string;
  locationLabel: string;
  currencyCode: string;
  priceMin: number | null;
  priceMax: number | null;
}

type SaveState =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'error'; message: string }
  | { kind: 'blocked'; message: string }
  | { kind: 'saved'; listing: ProviderListing };

type RecordView = ReturnType<
  ReturnType<typeof createListingRecordLoader>['view']
>;

interface UpdatePlan {
  body: UpdateProviderListingRequest;
  changed: boolean;
  errors: readonly string[];
}

function sameId(left: string, right: string): boolean {
  return left.toLowerCase() === right.toLowerCase();
}

function buildUpdatePlan(
  current: EditableListing,
  fields: DraftFields
): UpdatePlan {

  const errors: string[] = [];

  const titleChanged =
    fields.title !== current.title;

  const categoryChanged =
    !sameId(fields.categoryId, current.categoryId);

  const descriptionChanged =
    fields.description !== (current.description ?? '');

  const locationChanged =
    fields.locationLabel !== (current.locationLabel ?? '');

  const currencyChanged =
    fields.currencyCode !== (current.currencyCode ?? '');

  const minChanged =
    fields.priceMin !== current.priceMin;

  const maxChanged =
    fields.priceMax !== current.priceMax;

  if (
    descriptionChanged &&
    !fields.description.trim()
  ) {
    errors.push('Description clearing is unavailable.');
  }

  if (
    locationChanged &&
    !fields.locationLabel.trim()
  ) {
    errors.push('Location clearing is unavailable.');
  }

  if (
    currencyChanged &&
    !fields.currencyCode.trim()
  ) {
    errors.push('Currency clearing is unavailable.');
  }

  if (minChanged && fields.priceMin === null) {
    errors.push('Minimum price clearing is unavailable.');
  }

  if (maxChanged && fields.priceMax === null) {
    errors.push('Maximum price clearing is unavailable.');
  }

  // Check both retained and changed prices.
  if (
    !validDraftPrice(fields.priceMin) ||
    !validDraftPrice(fields.priceMax)
  ) {
    errors.push('The effective price values are invalid.');
  }

  if (
    fields.priceMin !== null &&
    fields.priceMax !== null &&
    fields.priceMin > fields.priceMax
  ) {
    errors.push('Minimum price must not exceed maximum price.');
  }

  const body: UpdateProviderListingRequest = {

    expectedVersion: current.version,

    ...(titleChanged
      ? { title: fields.title }
      : {}),

    ...(categoryChanged
      ? { categoryId: fields.categoryId }
      : {}),

    ...(descriptionChanged
      ? { description: fields.description }
      : {}),

    ...(locationChanged
      ? { locationLabel: fields.locationLabel }
      : {}),

    ...(currencyChanged
      ? { currencyCode: fields.currencyCode }
      : {}),

    ...(minChanged && fields.priceMin !== null
      ? { priceMin: fields.priceMin }
      : {}),

    ...(maxChanged && fields.priceMax !== null
      ? { priceMax: fields.priceMax }
      : {})

  };

  const changed =
    titleChanged ||
    categoryChanged ||
    descriptionChanged ||
    locationChanged ||
    currencyChanged ||
    minChanged ||
    maxChanged;

  if (Object.keys(body).length > 1) {

    errors.push(
      ...validateUpdateListing(current.listingId, body)
    );

  }

  return {
    body,
    changed,
    errors: [...new Set(errors)]
  };

}

function matchesUpdatedRecord(
  previous: ProviderListing,
  patch: UpdateProviderListingRequest,
  response: unknown
): response is ProviderListing {

  if (!validListing(response)) {
    return false;
  }

  return sameId(response.listingId, previous.listingId) &&
    sameId(response.providerId, previous.providerId) &&
    sameId(
      response.categoryId,
      patch.categoryId ?? previous.categoryId
    ) &&
    response.status === previous.status &&
    response.listingType === previous.listingType &&
    response.version !== previous.version &&
    response.title ===
      (patch.title ?? previous.title) &&
    response.description ===
      (patch.description ?? previous.description) &&
    response.locationLabel ===
      (patch.locationLabel ?? previous.locationLabel) &&
    response.currencyCode ===
      (patch.currencyCode ?? previous.currencyCode) &&
    response.priceMin ===
      (patch.priceMin ?? previous.priceMin) &&
    response.priceMax ===
      (patch.priceMax ?? previous.priceMax);

}

@Component({
  selector: 'app-edit-listing',
  standalone: true,
  imports: [
    RouterLink,
    ReactiveFormsModule
  ],
  templateUrl: './edit-listing.html',
  styleUrl: './edit-listing.scss'
})
export class EditListing implements OnChanges {

  readonly listing =
    input<EditableListing | null>(null);

  readonly profile =
    input<ProviderProfile | null>(null);

  readonly categories =
    input<readonly ServiceCategory[]>([]);

  private readonly loader =
    createListingRecordLoader();

  readonly view = this.loader.view;

  private readonly auth = this.loader.configured
    ? inject(AuthService)
    : null;

  private readonly listings = this.loader.configured
    ? inject(ProviderListingService)
    : null;

  private readonly saveState =
    signal<SaveState>({ kind: 'idle' });

  private saveBase: RecordView | null = null;

  private saveSubscription: Subscription | null = null;

  private readonly rawPriceErrors = {
    priceMin: false,
    priceMax: false
  };

  readonly form = new FormGroup({

    title: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.maxLength(150)
      ]
    }),

    categoryId: new FormControl('', {
      nonNullable: true,
      validators: Validators.required
    }),

    description: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(2000)
    }),

    locationLabel: new FormControl('', {
      nonNullable: true,
      validators: Validators.maxLength(200)
    }),

    currencyCode: new FormControl('', {
      nonNullable: true,
      validators: Validators.pattern(/^[A-Z]{3}$/)
    }),

    priceMin: new FormControl<number | null>(
      null,
      [Validators.min(0)]
    ),

    priceMax: new FormControl<number | null>(
      null,
      [Validators.min(0)]
    )

  });

  constructor() {

    this.form.disable({ emitEvent: false });

    if (!this.loader.configured) {
      return;
    }

    effect(onCleanup => {

      this.view();

      untracked(() => {

        this.saveState.set({ kind: 'idle' });
        this.saveBase = null;

        this.resetDraft();

      });

      onCleanup(() => {

        this.saveSubscription?.unsubscribe();
        this.saveSubscription = null;

      });

    });

  }

  get mutation(): SaveState {

    return this.saveBase === this.view()
      ? this.saveState()
      : { kind: 'idle' };

  }

  get locked(): boolean {

    return [
      'saving',
      'saved',
      'blocked'
    ].includes(this.mutation.kind);

  }

  displayListing(): EditableListing | null {

    if (!this.loader.configured) {
      return this.listing();
    }

    const view = this.view();

    if (view.kind !== 'ready') {
      return null;
    }

    const mutation = this.mutation;

    return mutation.kind === 'saved'
      ? mutation.listing
      : view.listing;

  }

  displayProfile(): ProviderProfile | null {

    if (!this.loader.configured) {
      return this.profile();
    }

    const view = this.view();

    return view.kind === 'ready'
      ? view.profile
      : null;

  }

  get activeCategories(): readonly ServiceCategory[] {

    if (!this.loader.configured) {
      return this.categories()
        .filter(category => category.isActive);
    }

    const view = this.view();

    return view.kind === 'ready'
      ? view.categories
      : [];

  }

  get canEdit(): boolean {

    const listing = this.displayListing();
    const profile = this.displayProfile();

    return !!listing &&
      !!profile &&
      profile.status === 'Approved' &&
      sameId(profile.providerId, listing.providerId) &&
      (listing.status === 'Draft' ||
        listing.status === 'ChangesRequested' ||
        listing.status === 'Unpublished') &&
      validRecordVersion(listing.version) &&
      this.activeCategories.length > 0;

  }

  private activeSession(): boolean {

    const session = this.auth?.state();

    return !!session &&
      session.status === 'authenticated' &&
      session.user.role === ROLES.provider &&
      Math.min(
        session.accessTokenExpiresAt,
        session.refreshTokenExpiresAt
      ) > Date.now();

  }

  get liveEligible(): boolean {

    return this.loader.configured &&
      this.view().kind === 'ready' &&
      this.activeSession() &&
      this.canEdit;

  }

  get priceRangeInvalid(): boolean {

    const min = this.form.controls.priceMin.value;
    const max = this.form.controls.priceMax.value;

    return min !== null &&
      max !== null &&
      min > max;

  }

  get pricePrecisionInvalid(): boolean {

    const { priceMin, priceMax } =
      this.form.getRawValue();

    return this.rawPriceErrors.priceMin ||
      this.rawPriceErrors.priceMax ||
      !validDraftPrice(priceMin) ||
      !validDraftPrice(priceMax);

  }

  get categoryInvalid(): boolean {

    return !this.activeCategories.some(category =>
      sameId(
        category.categoryId,
        this.form.controls.categoryId.value
      )
    );

  }

  get titleInvalid(): boolean {

    return !this.form.controls.title.value.trim();

  }

  private get updatePlan(): UpdatePlan | null {

    const listing = this.displayListing();

    return listing
      ? buildUpdatePlan(listing, this.form.getRawValue())
      : null;

  }

  get editErrors(): readonly string[] {

    return this.liveEligible
      ? this.updatePlan?.errors ?? []
      : [];

  }

  get canSave(): boolean {

    const plan = this.updatePlan;

    return this.liveEligible &&
      !this.locked &&
      this.form.enabled &&
      this.form.valid &&
      !this.categoryInvalid &&
      !this.titleInvalid &&
      !this.priceRangeInvalid &&
      !this.pricePrecisionInvalid &&
      !!plan &&
      plan.changed &&
      plan.errors.length === 0 &&
      Object.keys(plan.body).length > 1;

  }

  get notice(): string {

    const view = this.view();

    if (view.kind === 'loading') {
      return 'Loading listing details and business eligibility...';
    }

    if (view.kind === 'invalid-id') {
      return 'The listing identifier is invalid.';
    }

    if (view.kind === 'not-found') {
      return 'The requested listing could not be loaded.';
    }

    if (view.kind === 'error') {
      return view.message;
    }

    switch (this.mutation.kind) {

      case 'saving':
        return 'Saving changes. Do not submit again.';

      case 'saved':
        return 'Draft changes saved successfully.';

      case 'error':
      case 'blocked':
        return this.mutation.message;

    }

    if (!this.liveEligible) {
      return 'Draft saving requires authenticated listing eligibility.';
    }

    return 'Save approved draft changes only. Review submission remains unavailable.';

  }

  ngOnChanges(changes: SimpleChanges): void {

    if (this.loader.configured) {
      return;
    }

    if (changes['listing']) {
      this.resetDraft();
    }

    this.syncEligibility();

  }

  checkPriceInput(
    field: 'priceMin' | 'priceMax',
    event: Event
  ): void {

    const element = event.target;

    if (!(element instanceof HTMLInputElement)) {
      return;
    }

    const raw = element.value;

    if (element.validity.badInput) {

      this.rawPriceErrors[field] = true;
      return;

    }

    if (!raw) {

      this.rawPriceErrors[field] = false;
      return;

    }

    const [whole, fraction = ''] = raw.split('.');

    const normalized =
      `${whole.replace(/^0+(?=\d)/, '')}.${fraction.padEnd(2, '0')}`;

    this.rawPriceErrors[field] =
      !/^\d+(?:\.\d{1,2})?$/.test(raw) ||
      !validDraftPrice(Number(raw)) ||
      Number(raw).toFixed(2) !== normalized;

  }

  resetDraft(): void {

    if (this.mutation.kind === 'saving') {
      return;
    }

    const listing = this.displayListing();

    const currentCategory = listing
      ? this.activeCategories.find(category =>
          sameId(category.categoryId, listing.categoryId)
        )
      : undefined;

    this.rawPriceErrors.priceMin = false;
    this.rawPriceErrors.priceMax = false;

    this.form.reset({

      title: listing?.title ?? '',

      categoryId:
        currentCategory?.categoryId ??
        listing?.categoryId ??
        '',

      description: listing?.description ?? '',
      locationLabel: listing?.locationLabel ?? '',
      currencyCode: listing?.currencyCode ?? '',
      priceMin: listing?.priceMin ?? null,
      priceMax: listing?.priceMax ?? null

    });

    this.syncEligibility();

  }

  private syncEligibility(): void {

    if (this.canEdit && !this.locked) {

      this.form.enable({ emitEvent: false });

    } else {

      this.form.disable({ emitEvent: false });

    }

  }

  reloadRecord(): void {

    if (
      this.mutation.kind !== 'blocked' ||
      !this.activeSession()
    ) {
      return;
    }

    // Explicit reload discards the stale local edit.
    // No automatic PATCH replay.
    this.loader.reload();

    this.saveBase = null;
    this.saveState.set({ kind: 'idle' });

    this.form.reset();
    this.form.disable({ emitEvent: false });

  }

  saveDraft(): void {

    const base = this.view();
    const session = this.auth?.state();

    if (
      !this.listings ||
      base.kind !== 'ready' ||
      !this.canSave ||
      !this.activeSession()
    ) {
      return;
    }

    const plan = buildUpdatePlan(
      base.listing,
      this.form.getRawValue()
    );

    if (
      !plan.changed ||
      plan.errors.length ||
      validateUpdateListing(
        base.listing.listingId,
        plan.body
      ).length
    ) {
      return;
    }

    // Synchronous lock prevents duplicate save actions.
    this.saveBase = base;
    this.saveState.set({ kind: 'saving' });
    this.syncEligibility();

    const stillCurrent = () =>
      this.view() === base &&
      this.auth?.state() === session &&
      this.activeSession();

    this.saveSubscription =
      this.listings.updateDraft(
        base.listing.listingId,
        plan.body
      ).subscribe({

        next: response => {

          if (!stillCurrent()) {
            return;
          }

          if (
            !matchesUpdatedRecord(
              base.listing,
              plan.body,
              response
            )
          ) {

            this.saveState.set({

              kind: 'blocked',

              message:
                'Save could not be confirmed. Reload the listing before trying again.'

            });

            this.syncEligibility();
            return;

          }

          this.saveState.set({
            kind: 'saved',
            listing: response
          });

          this.resetDraft();

        },

        error: (error: unknown) => {

          if (!stillCurrent()) {
            return;
          }

          const status =
            typeof error === 'object' &&
            error !== null &&
            'status' in error
              ? error.status
              : null;

          if (status === 400) {

            this.saveState.set({

              kind: 'error',

              message:
                'The update was rejected by validation. Review your changes.'

            });

          } else {

            this.saveState.set({

              kind: 'blocked',

              message: status === 409
                ? 'The listing or eligibility has changed. Reload the latest record before saving.'
                : status === 401 || status === 403
                  ? 'Authorization could not be verified. Reload after checking your session.'
                  : 'Save could not be confirmed. Reload the latest record before trying again.'

            });

          }

          this.syncEligibility();

        }

      });

  }

}
