import { BusinessSetupSteps } from '../../components/business-setup-steps/business-setup-steps';
import { ProviderBanner } from '../../components/provider-banner/provider-banner';
import type {
  UpdateProviderProfileRequest
} from '../../models/provider-profile.model';

import {
  validateUpdateProfile
} from '../../services/profile-mutation.validation';

import { Subscription } from 'rxjs';

import {
  ProviderCategoryService
} from '../../services/provider-category.service';

import type {
  ServiceCategory
} from '../../models/service-category.model';

import {
  ProviderAccountService
} from '../../services/provider-account.service';

import {
  validateBusinessDetails,
  validateCreateProfile
} from '../../services/profile-mutation.validation';

import type {
  CreateProviderProfileRequest
} from '../../models/provider-profile.model';

import {
  Component,
  computed,
  effect,
  inject,
  input,
  signal
} from '@angular/core';

import { RouterLink } from '@angular/router';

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

import type {
  ProviderProfile
} from '../../models/provider-profile.model';

import {
  ProviderProfileService
} from '../../services/provider-profile.service';

type ProfileView =
  | { kind: 'unavailable' }
  | { kind: 'loading' }
  | { kind: 'ready'; profile: ProviderProfile }
  | { kind: 'not-found' }
  | { kind: 'error'; message: string };

function validVersion(value: unknown): boolean {

  if (
    typeof value !== 'string' ||
    !/^[A-Za-z0-9+/]{11}=$/.test(value)
  ) {
    return false;
  }

  try {

    const decoded = atob(value);

    return decoded.length === 8 &&
      btoa(decoded) === value;

  } catch {
    return false;
  }
}

function validProfile(
  value: unknown
): value is ProviderProfile {

  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value)
  ) {
    return false;
  }

  const data = value as Record<string, unknown>;

  const statuses = [
    'Draft',
    'PendingReview',
    'Approved',
    'ChangesRequested',
    'Rejected',
    'Suspended'
  ];

  return (

    typeof data['providerId'] === 'string' &&

    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      .test(data['providerId']) &&

    data['providerId'] !==
      '00000000-0000-0000-0000-000000000000' &&

    typeof data['businessName'] === 'string' &&

    data['businessName'].trim().length > 0 &&

    data['businessName'].length <= 150 &&

    (
      data['description'] === null ||
      (
        typeof data['description'] === 'string' &&
        data['description'].length <= 2000
      )
    ) &&

    typeof data['status'] === 'string' &&

    statuses.includes(data['status']) &&

    validVersion(data['version']) &&

    Array.isArray(data['allowedEditFields']) &&

    data['allowedEditFields'].every(
      field => typeof field === 'string'
    ) &&

    (
      data['reviewFeedback'] === null ||
      typeof data['reviewFeedback'] === 'string'
    )

  );
}

function profileError(error: unknown): ProfileView {

  const status =
    typeof error === 'object' &&
    error !== null &&
    'status' in error
      ? error.status
      : null;

  switch (status) {

    case 404:
      return { kind: 'not-found' };

    case 401:
      return {
        kind: 'error',
        message: 'Authentication is required.'
      };

    case 403:
      return {
        kind: 'error',
        message: 'You do not have access to business profile information.'
      };

    case 0:
    case 503:
      return {
        kind: 'error',
        message: 'The business profile service is temporarily unavailable.'
      };

    default:
      return {
        kind: 'error',
        message: 'Business profile information could not be loaded.'
      };

  }
}

type CreationPhase =
  | 'editing'
  | 'saving'
  | 'blocked'
  | 'saved';

/** Optional business details as typed in the form ('' = not given). */
interface BusinessDetailsDraft {
  categoryId: string;
  locationLabel: string;
  contactEmail: string;
  contactPhone: string;
}

const EMPTY_DETAILS: BusinessDetailsDraft = {
  categoryId: '',
  locationLabel: '',
  contactEmail: '',
  contactPhone: ''
};

const DETAIL_FIELDS = [
  'categoryId',
  'locationLabel',
  'contactEmail',
  'contactPhone'
] as const;

interface CreationState extends BusinessDetailsDraft {
  session: AuthState;
  phase: CreationPhase;
  businessName: string;
  description: string;
  message: string;
}

function isActiveProvider(
  session: AuthState | undefined
): session is Extract<AuthState, { status: 'authenticated' }> {

  return !!session &&
    session.status === 'authenticated' &&
    session.user.role === ROLES.provider &&
    Math.min(
      session.accessTokenExpiresAt,
      session.refreshTokenExpiresAt
    ) > Date.now();

}

function errorStatus(error: unknown): unknown {

  return typeof error === 'object' &&
    error !== null &&
    'status' in error
      ? error.status
      : null;

}

type ProfileEditField =
  | 'businessName'
  | 'description'
  | 'categoryId'
  | 'locationLabel'
  | 'contactEmail'
  | 'contactPhone';

interface ProfileEditState extends BusinessDetailsDraft {
  session: AuthState;
  base: ProviderProfile;
  phase: 'editing' | 'saving' | 'blocked' | 'saved';
  businessName: string;
  description: string;
  message: string;
}

@Component({
  selector: 'app-business-profile',
  standalone: true,
  imports: [RouterLink, ProviderBanner, BusinessSetupSteps],
  templateUrl: './business-profile.html',
  styleUrl: './business-profile.scss'
})
export class BusinessProfile {

  readonly setupMode = input(false);

  // Preserve the existing presentation input.
  readonly profile = input<ProviderProfile | null>(null);

  private readonly config = inject(API_CONFIG);

  private readonly auth = this.config.baseUrl
    ? inject(AuthService)
    : null;

  private readonly service = this.auth
    ? inject(ProviderProfileService)
    : null;

  private readonly result = signal<{
    session: AuthState;
    view: ProfileView;
  } | null>(null);

  readonly view = computed<ProfileView>(() => {

    const session = this.auth?.state();
    const result = this.result();

    return result && result.session === session
      ? result.view
      : { kind: 'unavailable' };

  });

  readonly displayProfile = computed(() => {

    // No network access in the isolated preview.
    // Retain the existing explicit presentation input.
    if (!this.config.baseUrl) {
      return this.profile();
    }

    const view = this.view();

    return view.kind === 'ready'
      ? view.profile
      : null;

  });

  private readonly accounts = this.auth
    ? inject(ProviderAccountService)
    : null;

  private readonly categoryService = this.auth
    ? inject(ProviderCategoryService)
    : null;

  /** Active service categories for the business category list. */
  readonly categories = signal<readonly ServiceCategory[]>([]);

  /** The category to show: the chosen one's name, even if it was later deactivated. */
  categoryLabel(): string {
    const id = this.fieldValue('categoryId');
    if (!id) {
      return '';
    }
    return this.categories().find(category => category.categoryId === id)?.name
      ?? this.displayProfile()?.categoryName
      ?? '';
  }

  private loadCategories(): void {
    this.categoryService?.getActiveCategories().subscribe({
      next: list => this.categories.set(
        Array.isArray(list)
          ? list.filter(category =>
              category?.isActive === true &&
              typeof category.categoryId === 'string' &&
              typeof category.name === 'string')
          : []),
      error: () => this.categories.set([])
    });
  }

  private readonly revision = signal(0);

  private readonly creationState =
    signal<CreationState | null>(null);

  private mutationSubscription: Subscription | null = null;

  readonly creation = computed(() => {

    const session = this.auth?.state();
    const state = this.creationState();

    return this.setupMode() &&
      isActiveProvider(session) &&
      state?.session === session
        ? state
        : null;

  });

  readonly canEnter = computed(() => {

    return this.view().kind === 'not-found' &&
      this.creation()?.phase === 'editing';

  });

  private createBody(): CreateProviderProfileRequest | null {

    const draft = this.creation();

    if (!draft) {
      return null;
    }

    const description = draft.description.trim();
    const location = draft.locationLabel.trim();
    const email = draft.contactEmail.trim();
    const phone = draft.contactPhone.trim();

    return {

      businessName: draft.businessName.trim(),

      ...(description
        ? { description }
        : {}),

      ...(draft.categoryId ? { categoryId: draft.categoryId } : {}),
      ...(location ? { locationLabel: location } : {}),
      ...(email ? { contactEmail: email } : {}),
      ...(phone ? { contactPhone: phone } : {})

    };

  }

  /** Problems with the optional details while setting up (name rules show elsewhere). */
  readonly creationDetailErrors = computed(() => {

    const body = this.createBody();

    return this.canEnter() && body
      ? validateBusinessDetails(body)
      : [];

  });

  readonly canCreate = computed(() => {

    const body = this.createBody();

    return this.canEnter() &&
      !!body &&
      validateCreateProfile(body).length === 0;

  });

  private readonly editState =
    signal<ProfileEditState | null>(null);

  readonly edit = computed(() => {

    const session = this.auth?.state();
    const state = this.editState();

    return !this.setupMode() &&
      isActiveProvider(session) &&
      state?.session === session
        ? state
        : null;

  });

  private profileAllowsEdit(
    profile: ProviderProfile,
    field: ProfileEditField
  ): boolean {

    return (
      profile.status === 'Draft' ||
      profile.status === 'ChangesRequested'
    ) &&
      validVersion(profile.version) &&
      profile.allowedEditFields.includes(field);

  }

  readonly canStartEdit = computed(() => {

    const session = this.auth?.state();
    const view = this.view();
    const edit = this.edit();

    return !this.setupMode() &&
      isActiveProvider(session) &&
      view.kind === 'ready' &&
      (!edit || edit.phase === 'saved') &&
      (
        this.profileAllowsEdit(view.profile, 'businessName') ||
        this.profileAllowsEdit(view.profile, 'description') ||
        DETAIL_FIELDS.some(field =>
          this.profileAllowsEdit(view.profile, field))
      );

  });

  startProfileEdit(): void {

    const session = this.auth?.state();
    const view = this.view();

    if (
      !isActiveProvider(session) ||
      view.kind !== 'ready' ||
      !this.canStartEdit()
    ) {
      return;
    }

    this.editState.set({

      session,
      base: view.profile,
      phase: 'editing',
      businessName: view.profile.businessName,
      description: view.profile.description ?? '',
      categoryId: view.profile.categoryId ?? '',
      locationLabel: view.profile.locationLabel ?? '',
      contactEmail: view.profile.contactEmail ?? '',
      contactPhone: view.profile.contactPhone ?? '',
      message: ''

    });

  }

  canEditField(field: ProfileEditField): boolean {

    const state = this.edit();
    const view = this.view();

    return !!state &&
      state.phase === 'editing' &&
      view.kind === 'ready' &&
      view.profile === state.base &&
      this.profileAllowsEdit(view.profile, field);

  }

  updateBusinessField(
    field: ProfileEditField,
    event: Event
  ): void {

    if (this.canEnter()) {

      this.updateCreationField(field, event);
      return;

    }

    if (!this.canEditField(field)) {
      return;
    }

    const element = event.target;

    if (
      !(element instanceof HTMLInputElement) &&
      !(element instanceof HTMLTextAreaElement) &&
      !(element instanceof HTMLSelectElement)
    ) {
      return;
    }

    const state = this.edit();

    if (!state) {
      return;
    }

    this.editState.set({

      ...state,
      [field]: element.value,
      message: ''

    });

  }

  private editPlan(): {
    body: UpdateProviderProfileRequest;
    errors: readonly string[];
    changed: boolean;
  } | null {

    const state = this.edit();

    if (!state) {
      return null;
    }

    const base = state.base;
    const errors: string[] = [];

    const nameChanged =
      state.businessName !== base.businessName;

    const descriptionChanged =
      state.description !== (base.description ?? '');

    if (
      nameChanged &&
      !this.profileAllowsEdit(base, 'businessName')
    ) {
      errors.push('Business name editing is not permitted.');
    }

    if (
      descriptionChanged &&
      !this.profileAllowsEdit(base, 'description')
    ) {
      errors.push('Description editing is not permitted.');
    }

    const changedDetails = DETAIL_FIELDS.filter(field =>
      state[field].trim() !== (base[field] ?? ''));

    for (const field of changedDetails) {
      if (!this.profileAllowsEdit(base, field)) {
        errors.push('These business details cannot be changed now.');
        break;
      }
    }

    const body: UpdateProviderProfileRequest = {

      expectedVersion: base.version,

      ...(nameChanged
        ? { businessName: state.businessName }
        : {}),

      ...(descriptionChanged
        ? { description: state.description }
        : {}),

      ...(changedDetails.includes('categoryId')
        ? { categoryId: state.categoryId || null }
        : {}),

      ...(changedDetails.includes('locationLabel')
        ? { locationLabel: state.locationLabel.trim() }
        : {}),

      ...(changedDetails.includes('contactEmail')
        ? { contactEmail: state.contactEmail.trim() }
        : {}),

      ...(changedDetails.includes('contactPhone')
        ? { contactPhone: state.contactPhone.trim() }
        : {})

    };

    const changed =
      nameChanged || descriptionChanged || changedDetails.length > 0;

    if (changed) {
      errors.push(...validateUpdateProfile(body));
    }

    return {
      body,
      errors,
      changed
    };

  }

  readonly editErrors = computed(() => {

    const state = this.edit();

    return state?.phase === 'editing'
      ? this.editPlan()?.errors ?? []
      : [];

  });

  readonly canSaveProfile = computed(() => {

    const state = this.edit();
    const view = this.view();
    const plan = this.editPlan();

    return !!state &&
      state.phase === 'editing' &&
      view.kind === 'ready' &&
      view.profile === state.base &&
      !!plan &&
      plan.changed &&
      plan.errors.length === 0;

  });

  cancelProfileEdit(): void {

    if (this.edit()?.phase !== 'editing') {
      return;
    }

    this.editState.set(null);

  }

  // ---- Submit for administrator review ----

  readonly submitting = signal(false);

  readonly submitMessage = signal<string | null>(null);

  readonly canSubmitProfile = computed(() => {

    const view = this.view();

    return !!this.service &&
      isActiveProvider(this.auth?.state()) &&
      view.kind === 'ready' &&
      (view.profile.status === 'Draft' ||
        view.profile.status === 'ChangesRequested') &&
      !!view.profile.description?.trim() &&
      !this.submitting();

  });

  readonly submitBlockedReason = computed(() => {

    const view = this.view();

    if (
      view.kind === 'ready' &&
      (view.profile.status === 'Draft' ||
        view.profile.status === 'ChangesRequested') &&
      !view.profile.description?.trim()
    ) {
      return 'Add a business description before submitting for review.';
    }

    return null;

  });

  submitProfile(): void {

    const session = this.auth?.state();
    const view = this.view();

    if (
      !this.service ||
      !isActiveProvider(session) ||
      !session ||
      view.kind !== 'ready' ||
      !this.canSubmitProfile()
    ) {
      return;
    }

    const base = view.profile;

    this.submitting.set(true);
    this.submitMessage.set(null);

    this.service.submitOwnProfile(base.version).subscribe({

      next: profile => {

        // Ignore a response that arrives after the session changed.
        if (this.auth?.state() !== session) {
          return;
        }

        this.result.set({
          session,
          view: { kind: 'ready', profile }
        });
        this.submitting.set(false);
        this.submitMessage.set(
          'Submitted. An administrator will review your business.'
        );

      },

      error: () => {

        this.submitting.set(false);
        this.submitMessage.set(
          'Submission could not be completed. Reload your profile and try again.'
        );

      }

    });

  }

  reloadProfileEdit(): void {

    if (
      this.edit()?.phase !== 'blocked' ||
      !isActiveProvider(this.auth?.state())
    ) {
      return;
    }

    // Discard stale local edits.
    // Never replay an uncertain PATCH automatically.

    this.editState.set(null);
    this.result.set(null);
    this.revision.update(value => value + 1);

  }

  saveProfileChanges(): void {

    const session = this.auth?.state();
    const state = this.edit();
    const view = this.view();
    const plan = this.editPlan();
    const revision = this.revision();

    if (
      !this.service ||
      !isActiveProvider(session) ||
      !this.canSaveProfile() ||
      !state ||
      !plan ||
      view.kind !== 'ready' ||
      view.profile !== state.base
    ) {
      return;
    }

    const base = state.base;
    const body = plan.body;

    // Prevent duplicate requests synchronously.

    this.editState.set({

      ...state,
      phase: 'saving',
      message: 'Saving business profile changes...'

    });

    const stillCurrent = () => {

      const current = this.view();

      return this.auth?.state() === session &&
        isActiveProvider(session) &&
        this.revision() === revision &&
        !this.setupMode() &&
        current.kind === 'ready' &&
        current.profile === base;

    };

    this.mutationSubscription =
      this.service.updateOwnProfile(body).subscribe({

        next: profile => {

          if (!stillCurrent()) {
            return;
          }

          if (
            !validProfile(profile) ||
            profile.providerId.toLowerCase() !==
              base.providerId.toLowerCase() ||
            profile.status !== base.status ||
            profile.version === base.version ||
            profile.businessName !==
              (body.businessName ?? base.businessName) ||
            profile.description !==
              (body.description ?? base.description)
          ) {

            this.editState.set({

              ...state,
              phase: 'blocked',
              message:
                'Save could not be confirmed. Reload your business profile before trying again.'

            });

            return;

          }

          this.result.set({

            session,
            view: {
              kind: 'ready',
              profile
            }

          });

          this.editState.set({

            session,
            base: profile,
            phase: 'saved',
            businessName: profile.businessName,
            description: profile.description ?? '',
            categoryId: profile.categoryId ?? '',
            locationLabel: profile.locationLabel ?? '',
            contactEmail: profile.contactEmail ?? '',
            contactPhone: profile.contactPhone ?? '',
            message: 'Business profile changes saved successfully.'

          });

        },

        error: (error: unknown) => {

          if (!stillCurrent()) {
            return;
          }

          const status = errorStatus(error);

          this.editState.set({

            ...state,

            phase: status === 400
              ? 'editing'
              : 'blocked',

            message: status === 400

              ? 'The changes were rejected by validation. Review your entries.'

              : status === 409

                ? 'The profile or editing eligibility has changed. Reload the latest profile before saving.'

                : status === 401 || status === 403

                  ? 'Authorization could not be verified. Reload after checking your session.'

                  : 'Save could not be confirmed. Reload the latest profile before trying again.'

          });

        }

      });

  }

  readonly notice = computed(() => {

    const creation = this.creation();
    const view = this.view();

    if (creation?.message) {
      return creation.message;
    }

    const edit = this.edit();

    if (edit?.message) {
      return edit.message;
    }

    switch (view.kind) {

      case 'loading':
        return 'Loading your business profile and eligibility...';

      case 'ready':
        return this.canStartEdit() || this.edit()?.phase === 'editing'
          ? 'Update your business name and description, then submit for review.'
          : 'Your business profile is shown below.';

      case 'not-found':

        return this.canEnter()
          ? 'Enter your business name and a short description, then save the draft.'
          : 'You have not set up your business yet. Use Business setup to start.';

      case 'error':
        return view.message;

      default:
        return 'Sign in as a service provider to see your business.';

    }

  });

  fieldValue(
    field: ProfileEditField
  ): string {

    const edit = this.edit();

    if (edit && edit.phase !== 'saved') {
      return edit[field];
    }

    const profile = this.displayProfile();

    if (profile) {
      return profile[field] ?? '';
    }

    return this.creation()?.[field] ?? '';

  }

  updateCreationField(
    field: ProfileEditField,
    event: Event
  ): void {

    if (!this.canEnter()) {
      return;
    }

    const element = event.target;

    if (
      !(element instanceof HTMLInputElement) &&
      !(element instanceof HTMLTextAreaElement) &&
      !(element instanceof HTMLSelectElement)
    ) {
      return;
    }

    const state = this.creation();

    if (!state) {
      return;
    }

    this.creationState.set({

      ...state,
      [field]: element.value,
      message: ''

    });

  }

  createDraft(): void {

    const session = this.auth?.state();
    const state = this.creation();
    const body = this.createBody();
    const revision = this.revision();

    if (
      !this.service ||
      !isActiveProvider(session) ||
      !this.canCreate() ||
      !state ||
      !body
    ) {
      return;
    }

    // Lock synchronously before sending POST.
    this.creationState.set({

      ...state,
      phase: 'saving',
      message: 'Saving your business draft...'

    });

    const stillCurrent = () =>

      this.auth?.state() === session &&
      isActiveProvider(session) &&
      this.revision() === revision &&
      this.setupMode();

    this.mutationSubscription =
      this.service.createOwnProfile(body).subscribe({

        next: profile => {

          if (!stillCurrent()) {
            return;
          }

          if (
            !validProfile(profile) ||
            profile.status !== 'Draft' ||
            profile.businessName !== body.businessName ||
            profile.description !== (body.description ?? null)
          ) {

            this.creationState.set({

              ...state,
              phase: 'blocked',
              message:
                'Creation could not be confirmed. Reload the business profile before trying again.'

            });

            return;

          }

          this.result.set({

            session,
            view: {
              kind: 'ready',
              profile
            }

          });

          this.creationState.set({

            session,
            phase: 'saved',
            businessName: '',
            description: '',
            ...EMPTY_DETAILS,
            message: 'Business draft saved. Submit it for review when you are ready.'

          });

        },

        error: (error: unknown) => {

          if (!stillCurrent()) {
            return;
          }

          const status = errorStatus(error);

          this.creationState.set({

            ...state,

            phase: status === 400
              ? 'editing'
              : 'blocked',

            message: status === 400

              ? 'The business details were rejected by validation. Review your entries.'

              : status === 409

                ? 'A business profile may already exist or another operation has changed it. Reload before trying again.'

                : status === 401 || status === 403

                  ? 'Authorization could not be verified. Reload after checking your session.'

                  : 'Creation could not be confirmed. Reload the business profile before trying again.'

          });

        }

      });

  }

  reloadCreation(): void {

    if (this.creation()?.phase !== 'blocked') {
      return;
    }

    if (!isActiveProvider(this.auth?.state())) {
      return;
    }

    // Discard stale local data and read the current record.
    // Never automatically repeat POST.
    this.creationState.set(null);
    this.result.set(null);
    this.revision.update(value => value + 1);

  }

  constructor() {

    if (isActiveProvider(this.auth?.state())) {
      this.loadCategories();
    }

    const auth = this.auth;
    const service = this.service;
    const accounts = this.accounts;

    if (!auth || !service || !accounts) {
      return;
    }

    effect(onCleanup => {

      const session = auth.state();
      const setup = this.setupMode();
      const revision = this.revision();

      this.result.set(null);
      this.creationState.set(null);
      this.editState.set(null);

      const reads = new Subscription();

      onCleanup(() => {

        reads.unsubscribe();

        this.mutationSubscription?.unsubscribe();
        this.mutationSubscription = null;

      });

      if (!isActiveProvider(session)) {
        return;
      }

      const stillCurrent = () =>

        auth.state() === session &&
        isActiveProvider(session) &&
        this.revision() === revision &&
        this.setupMode() === setup;

      this.result.set({

        session,
        view: { kind: 'loading' }

      });

      reads.add(

        service.getOwnProfile().subscribe({

          next: profile => {

            if (!stillCurrent()) {
              return;
            }

            this.result.set({

              session,

              view: validProfile(profile)

                ? { kind: 'ready', profile }

                : {
                    kind: 'error',
                    message: 'Invalid business profile response.'
                  }

            });

          },

          error: (error: unknown) => {

            if (!stillCurrent()) {
              return;
            }

            if (errorStatus(error) !== 404 || !setup) {

              this.result.set({

                session,
                view: profileError(error)

              });

              return;

            }

            // A profile 404 alone is insufficient.
            // Verify the active account with the approved
            // owner-scoped Account API before enabling creation.
            reads.add(

              accounts.getOwnAccount().subscribe({

                next: account => {

                  if (!stillCurrent()) {
                    return;
                  }

                  if (
                    !account ||
                    typeof account.userId !== 'string' ||
                    account.userId.toLowerCase() !==
                      session.user.userId.toLowerCase() ||
                    typeof account.fullName !== 'string' ||
                    typeof account.email !== 'string' ||
                    typeof account.isEmailVerified !== 'boolean' ||
                    (
                      account.phoneNumber !== null &&
                      typeof account.phoneNumber !== 'string'
                    )
                  ) {

                    this.result.set({

                      session,

                      view: {
                        kind: 'error',
                        message: 'Provider account identity could not be verified.'
                      }

                    });

                    return;

                  }

                  this.result.set({

                    session,
                    view: { kind: 'not-found' }

                  });

                  this.creationState.set({

                    session,
                    phase: 'editing',
                    businessName: '',
                    description: '',
                    ...EMPTY_DETAILS,
                    message: ''

                  });

                },

                error: () => {

                  if (!stillCurrent()) {
                    return;
                  }

                  this.result.set({

                    session,

                    view: {
                      kind: 'error',
                      message: 'Provider account eligibility could not be verified.'
                    }

                  });

                }

              })

            );

          }

        })

      );

    });

  }

}
