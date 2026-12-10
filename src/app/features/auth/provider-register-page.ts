import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PasswordToggle } from '../../shared/directives/password-toggle';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { API_CONFIG, buildApiUrl } from '../../core/config/api.config';
import { ROLES } from '../../core/models/auth.models';
import { AuthService } from '../../core/services/auth.service';
import { normalizeHttpError } from '../../core/services/http-error';

interface OtpChallenge {
  readonly usesEmailLink?: boolean;
  readonly challengeId: string;
  readonly destinationMasked: string;
}

/**
 * Service provider self sign-up: the same register → email code → sign-in flow
 * travelers use in the app, but the account gets the ServiceProvider role.
 * After signing in, the provider completes the business profile and an
 * administrator reviews it before listings go live.
 */
@Component({
  selector: 'sm-provider-register-page',
  imports: [FormsModule, RouterLink, PasswordToggle],
  template: `
    <main class="login sm-theme">
      <section class="panel" aria-labelledby="register-heading">
        <p class="brand">SoloMate</p>

        @if (step() === 'details') {
          <h1 id="register-heading">Create a service provider account</h1>
          <p class="lead">
            Offer food, guides, places, festivals and other local experiences to travelers.
          </p>
          <form (ngSubmit)="register()" novalidate>
            <div class="sm-field">
              <label class="sm-label" for="reg-name">Full name</label>
              <input id="reg-name" class="sm-control" name="fullName" autocomplete="name"
                required maxlength="150" [(ngModel)]="fullName" [disabled]="busy()" />
            </div>
            <div class="sm-field">
              <label class="sm-label" for="reg-email">Email</label>
              <input id="reg-email" class="sm-control" type="email" name="email"
                autocomplete="email" required maxlength="256" [(ngModel)]="email"
                [disabled]="busy()" />
            </div>
            <div class="sm-field">
              <label class="sm-label" for="reg-password">Password</label>
              <input id="reg-password" class="sm-control" type="password" smPasswordToggle name="password"
                autocomplete="new-password" required [(ngModel)]="password" [disabled]="busy()" />
              <small class="hint">At least 8 characters. Avoid common passwords.</small>
            </div>
            <div class="sm-field">
              <label class="sm-label" for="reg-confirm">Confirm password</label>
              <input id="reg-confirm" class="sm-control" type="password" smPasswordToggle name="confirm"
                autocomplete="new-password" required [(ngModel)]="confirm" [disabled]="busy()" />
            </div>
            @if (error()) {
              <p class="sm-field-error" role="alert">{{ error() }}</p>
            }
            <button class="sm-button" type="submit" [disabled]="busy()">
              {{ busy() ? 'Creating account…' : 'Create account' }}
            </button>
          </form>
        } @else if (challenge()?.usesEmailLink) {
          <h1 id="register-heading">Check your email</h1>
          <p class="lead">Open the link sent to <strong>{{ challenge()?.destinationMasked }}</strong>, confirm your email, then return here to sign in.</p>
          @if (error()) { <p class="sm-field-error" role="alert">{{ error() }}</p> }
          @if (notice()) { <p class="notice" role="status">{{ notice() }}</p> }
          <button class="sm-button sm-button--outline" type="button" (click)="resend()" [disabled]="busy()">Resend link</button>
        } @else {
          <h1 id="register-heading">Verify your email</h1>
          <p class="lead">
            We sent a 6-digit code to <strong>{{ challenge()?.destinationMasked }}</strong>.
          </p>
          <form (ngSubmit)="verify()" novalidate>
            <div class="sm-field">
              <label class="sm-label" for="reg-code">Verification code</label>
              <input id="reg-code" class="sm-control code" name="code" inputmode="numeric"
                autocomplete="one-time-code" maxlength="6" required [(ngModel)]="code"
                [disabled]="busy()" />
            </div>
            @if (error()) {
              <p class="sm-field-error" role="alert">{{ error() }}</p>
            }
            @if (notice()) {
              <p class="notice" role="status">{{ notice() }}</p>
            }
            <button class="sm-button" type="submit" [disabled]="busy()">
              {{ busy() ? 'Verifying…' : 'Verify and sign in' }}
            </button>
            <button class="sm-button sm-button--outline" type="button" (click)="resend()"
              [disabled]="busy()">
              Send a new code
            </button>
          </form>
        }

        <p class="switch">
          <a routerLink="/service-provider/login">Already have an account? Sign in</a>
        </p>
      </section>
    </main>
  `,
  styles: `
    .login {
      min-height: 100dvh;
      display: grid;
      place-items: center;
      padding: 24px;
      box-sizing: border-box;
      background: var(--sm-canvas);
    }
    .panel {
      width: min(100%, 440px);
      padding: 32px;
      box-sizing: border-box;
      background: var(--sm-surface);
      border: 1px solid var(--sm-border);
      border-radius: 16px;
    }
    .brand {
      margin: 0 0 8px;
      color: var(--sm-forest);
      font-weight: 700;
      font-size: 24px;
    }
    h1 {
      margin: 0;
      color: var(--sm-text);
    }
    .lead {
      margin: 8px 0 24px;
      color: var(--sm-text-secondary);
    }
    form {
      display: grid;
      gap: 16px;
    }
    .hint {
      color: var(--sm-text-secondary);
    }
    .code {
      letter-spacing: 0.4em;
      font-size: 20px;
      text-align: center;
    }
    .notice {
      margin: 0;
      color: var(--sm-forest);
    }
    .switch {
      margin: 16px 0 0;
      text-align: center;
    }
    .sm-button {
      width: 100%;
    }
  `,
})
export class ProviderRegisterPage {
  readonly #http = inject(HttpClient);
  readonly #api = inject(API_CONFIG);
  readonly #auth = inject(AuthService);
  readonly #router = inject(Router);

  fullName = '';
  email = '';
  password = '';
  confirm = '';
  code = '';

  readonly step = signal<'details' | 'verify'>('details');
  readonly challenge = signal<OtpChallenge | null>(null);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  async register(): Promise<void> {
    if (this.busy()) return;
    const fullName = this.fullName.trim();
    const email = this.email.trim();
    if (fullName.length < 2) return this.error.set('Enter your full name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return this.error.set('Enter a valid email.');
    if (this.password.length < 8) return this.error.set('Password must be at least 8 characters.');
    if (this.password !== this.confirm) return this.error.set('Passwords do not match.');

    const result = await this.#post<OtpChallenge>('register', {
      fullName,
      email,
      password: this.password,
      confirmPassword: this.confirm,
      accountType: 'ServiceProvider',
    });
    if (result) {
      this.challenge.set(result);
      this.step.set('verify');
    }
  }

  async verify(): Promise<void> {
    const challenge = this.challenge();
    if (this.busy() || !challenge) return;
    const code = this.code.trim();
    if (!/^\d{6}$/.test(code)) return this.error.set('Enter the 6-digit code from the email.');

    const verified = await this.#post<unknown>('verify-email', {
      challengeId: challenge.challengeId,
      code,
    });
    if (verified === null) return;

    this.busy.set(true);
    try {
      const login = await this.#auth.login({ email: this.email.trim(), password: this.password });
      const state = this.#auth.currentState();
      if (login.ok && state.status === 'authenticated' && state.user.role === ROLES.provider) {
        await this.#router.navigateByUrl('/service-provider/business-profile/setup');
        return;
      }
      await this.#router.navigateByUrl('/service-provider/login');
    } finally {
      this.busy.set(false);
    }
  }

  async resend(): Promise<void> {
    const challenge = this.challenge();
    if (this.busy() || !challenge) return;
    const next = await this.#post<OtpChallenge>('resend-otp', {
      challengeId: challenge.challengeId,
    });
    if (next) {
      this.challenge.set(next);
      this.notice.set(next.usesEmailLink ? 'Check your email for the latest link.' : 'A new code is on its way.');
    }
  }

  /** Posts to /api/auth/{operation}; returns null (with a message shown) on failure. */
  async #post<T>(operation: string, body: object): Promise<T | null> {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const url = buildApiUrl(this.#api, 'auth', operation);
      return (await firstValueFrom(this.#http.post<T>(url, body))) ?? ({} as T);
    } catch (error) {
      const problem = normalizeHttpError(error);
      this.error.set(this.#message(operation, problem.status, problem.title));
      return null;
    } finally {
      this.busy.set(false);
    }
  }

  #message(operation: string, status: number | null, title: string): string {
    if (status === 429) return 'Too many attempts. Please wait a few minutes and try again.';
    if (status === null || status === 0 || status === 503) {
      return 'Sign-up is temporarily unavailable. Please try again later.';
    }
    if (operation === 'register' && status === 400) {
      return 'This account could not be created. The email may already be registered, or the password is too common.';
    }
    if (operation === 'verify-email' && status === 400) {
      return 'That code is wrong or has expired. Check the email or send a new code.';
    }
    return title || 'Something went wrong. Please try again.';
  }
}
