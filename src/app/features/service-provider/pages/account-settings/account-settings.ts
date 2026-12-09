import {
  Component,
  computed,
  effect,
  inject,
  input,
  signal
} from '@angular/core';

import { RouterLink } from '@angular/router';
import { SignOutButton } from '../../../../shared/components/sign-out-button/sign-out-button';
import { Subscription } from 'rxjs';

import {
  API_CONFIG
} from '../../../../core/config/api.config';

import {
  AuthService
} from '../../../../core/services/auth.service';

import {
  ROLES,
  type AuthState
} from '../../../../core/models/auth.models';

import {
  ProviderAccountService
} from '../../services/provider-account.service';

import {
  ProviderProfileService
} from '../../services/provider-profile.service';

import {
  validProfile
} from '../../services/listing-record.loader';

import type {
  ProviderAccountResponse
} from '../../models/provider-account.model';

import type {
  ProviderProfile
} from '../../models/provider-profile.model';

type SettingsView =
  | { kind: 'unavailable' }
  | { kind: 'loading' }
  | {
      kind: 'ready';
      account: ProviderAccountResponse;
      profile: ProviderProfile | null;
    }
  | {
      kind: 'error';
      message: string;
    };

function activeProvider(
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

function validAccount(
  account: ProviderAccountResponse,
  userId: string
): boolean {

  return !!account &&
    typeof account.userId === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      .test(account.userId) &&
    account.userId !== '00000000-0000-0000-0000-000000000000' &&
    account.userId.toLowerCase() === userId.toLowerCase() &&
    typeof account.fullName === 'string' &&
    account.fullName.trim().length > 0 &&
    typeof account.email === 'string' &&
    account.email.trim().length > 0 &&
    typeof account.isEmailVerified === 'boolean' &&
    (
      account.phoneNumber === null ||
      typeof account.phoneNumber === 'string'
    );

}

function statusOf(error: unknown): unknown {

  return typeof error === 'object' &&
    error !== null &&
    'status' in error
      ? error.status
      : null;

}

function safeError(error: unknown): SettingsView {

  switch (statusOf(error)) {

    case 401:
      return {
        kind: 'error',
        message: 'An authenticated provider session is required.'
      };

    case 403:
      return {
        kind: 'error',
        message: 'Access to account information is unavailable.'
      };

    case 0:
    case 503:
      return {
        kind: 'error',
        message: 'Account services are temporarily unavailable.'
      };

    default:
      return {
        kind: 'error',
        message: 'Account information could not be loaded.'
      };

  }

}

@Component({
  selector: 'app-account-settings',
  standalone: true,
  imports: [RouterLink, SignOutButton],
  templateUrl: './account-settings.html',
  styleUrl: './account-settings.scss'
})
export class AccountSettings {

  readonly account =
    input<ProviderAccountResponse | null>(null);

  readonly profile =
    input<ProviderProfile | null>(null);

  private readonly config = inject(API_CONFIG);

  private readonly auth = this.config.baseUrl
    ? inject(AuthService)
    : null;

  private readonly accounts = this.auth
    ? inject(ProviderAccountService)
    : null;

  private readonly profiles = this.auth
    ? inject(ProviderProfileService)
    : null;

  private readonly result = signal<{
    session: AuthState;
    view: SettingsView;
  } | null>(null);

  readonly view = computed<SettingsView>(() => {

    const session = this.auth?.state();
    const result = this.result();

    return activeProvider(session) &&
      result?.session === session
        ? result.view
        : { kind: 'unavailable' };

  });

  readonly displayAccount = computed(() => {

    if (!this.config.baseUrl) {
      return this.account();
    }

    const view = this.view();

    return view.kind === 'ready'
      ? view.account
      : null;

  });

  readonly displayProfile = computed(() => {

    if (!this.config.baseUrl) {
      return this.profile();
    }

    const view = this.view();

    return view.kind === 'ready'
      ? view.profile
      : null;

  });

  readonly notice = computed(() => {

    const view = this.view();

    switch (view.kind) {

      case 'loading':
        return 'Loading your account information...';

      case 'ready':
        return view.profile

          ? 'Account information is read only.'

          : 'Account information loaded. No business profile was returned.';

      case 'error':
        return view.message;

      default:
        return 'Account information requires an authenticated provider session and available API services.';

    }

  });

  get emailVerificationLabel(): string {

    const account = this.displayAccount();

    return !account
      ? 'Unavailable'
      : account.isEmailVerified
        ? 'Verified'
        : 'Not verified';

  }

  constructor() {

    const auth = this.auth;
    const accounts = this.accounts;
    const profiles = this.profiles;

    if (!auth || !accounts || !profiles) {
      return;
    }

    effect(onCleanup => {

      const session = auth.state();

      this.result.set(null);

      const requests = new Subscription();

      onCleanup(() => requests.unsubscribe());

      if (!activeProvider(session)) {
        return;
      }

      const stillCurrent = () =>
        auth.state() === session &&
        activeProvider(session);

      const publish = (view: SettingsView) => {

        if (stillCurrent()) {

          this.result.set({
            session,
            view
          });

        }

      };

      publish({ kind: 'loading' });

      requests.add(

        accounts.getOwnAccount().subscribe({

          next: account => {

            if (!stillCurrent()) {
              return;
            }

            if (!validAccount(account, session.user.userId)) {

              publish({
                kind: 'error',
                message: 'Provider account identity could not be verified.'
              });

              return;

            }

            // Only read the profile after the account
            // identity has been validated.

            requests.add(

              profiles.getOwnProfile().subscribe({

                next: profile => {

                  if (!validProfile(profile)) {

                    publish({
                      kind: 'error',
                      message: 'Invalid business profile response.'
                    });

                    return;

                  }

                  publish({
                    kind: 'ready',
                    account,
                    profile
                  });

                },

                error: (error: unknown) => {

                  // 404 does not prove that a profile
                  // has never been registered.

                  if (statusOf(error) === 404) {

                    publish({
                      kind: 'ready',
                      account,
                      profile: null
                    });

                    return;

                  }

                  publish(safeError(error));

                }

              })

            );

          },

          error: (error: unknown) => {

            publish(safeError(error));

          }

        })

      );

    });

  }

}