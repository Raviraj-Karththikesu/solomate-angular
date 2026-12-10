import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PasswordToggle } from '../../shared/directives/password-toggle';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { API_CONFIG, buildApiUrl } from '../../core/config/api.config';
import { ROLES } from '../../core/models/auth.models';
import { normalizeHttpError } from '../../core/services/http-error';

interface RecoveryChallenge {
  readonly usesEmailLink?: boolean;
  readonly challengeId: string;
}

interface RecoveryToken {
  readonly resetToken: string;
}

type Step = 'email' | 'code' | 'password' | 'done';

/**
 * Forgot password: email → 6-digit code from the email → new password, then
 * back to the sign-in page of the portal the user came from. The server never
 * says whether the email has an account, so neither does this page.
 */
@Component({
  selector: 'sm-forgot-password-page',
  imports: [FormsModule, RouterLink, PasswordToggle],
  template: `
    <main class="login sm-theme">
      <section class="panel" aria-labelledby="forgot-heading">
        <p class="brand">SoloMate</p>

        @switch (step()) {
          @case ('email') {
            <h1 id="forgot-heading">Forgot your password?</h1>
            <p class="lead">Enter your account email. We will send you a 6-digit code.</p>
            <form (ngSubmit)="sendCode()" novalidate>
              <div class="sm-field">
                <label class="sm-label" for="forgot-email">Email</label>
                <input id="forgot-email" class="sm-control" type="email" name="email"
                  autocomplete="email" required maxlength="256" [(ngModel)]="email"
                  [disabled]="busy()" />
              </div>
              @if (error()) { <p class="sm-field-error" role="alert">{{ error() }}</p> }
              <button class="sm-button" type="submit" [disabled]="busy()">
                {{ busy() ? 'Sending…' : 'Send code' }}
              </button>
            </form>
          }
          @case ('code') {
            <h1 id="forgot-heading">Enter the code</h1>
            <p class="lead">
              If <strong>{{ email.trim() }}</strong> has a SoloMate account, a 6-digit code is on
              its way. Check your inbox and spam folder.
            </p>
            <form (ngSubmit)="verifyCode()" novalidate>
              <div class="sm-field">
                <label class="sm-label" for="forgot-code">Code</label>
                <input id="forgot-code" class="sm-control code" name="code" inputmode="numeric"
                  autocomplete="one-time-code" maxlength="6" required [(ngModel)]="code"
                  [disabled]="busy()" />
              </div>
              @if (error()) { <p class="sm-field-error" role="alert">{{ error() }}</p> }
              @if (notice()) { <p class="notice" role="status">{{ notice() }}</p> }
              <button class="sm-button" type="submit" [disabled]="busy()">
                {{ busy() ? 'Checking…' : 'Continue' }}
              </button>
              <button class="sm-button sm-button--outline" type="button" (click)="resend()"
                [disabled]="busy()">
                Send a new code
              </button>
            </form>
          }
          @case ('password') {
            <h1 id="forgot-heading">Choose a new password</h1>
            <form (ngSubmit)="resetPassword()" novalidate>
              <div class="sm-field">
                <label class="sm-label" for="forgot-password">New password</label>
                <input id="forgot-password" class="sm-control" type="password" smPasswordToggle name="password"
                  autocomplete="new-password" required [(ngModel)]="password" [disabled]="busy()" />
                <small class="hint">At least 8 characters. Avoid common passwords.</small>
              </div>
              <div class="sm-field">
                <label class="sm-label" for="forgot-confirm">Confirm new password</label>
                <input id="forgot-confirm" class="sm-control" type="password" smPasswordToggle name="confirm"
                  autocomplete="new-password" required [(ngModel)]="confirm" [disabled]="busy()" />
              </div>
              @if (error()) { <p class="sm-field-error" role="alert">{{ error() }}</p> }
              <button class="sm-button" type="submit" [disabled]="busy()">
                {{ busy() ? 'Saving…' : 'Save new password' }}
              </button>
            </form>
          }
          @case ('done') {
            <h1 id="forgot-heading">Password changed</h1>
            <p class="lead" role="status">Sign in with your new password.</p>
            <a class="sm-button" [routerLink]="loginPath">Go to sign in</a>
          }
        }

        @if (step() !== 'done') {
          <p class="switch"><a [routerLink]="loginPath">Back to sign in</a></p>
        }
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
    h1 { margin: 0; color: var(--sm-text); }
    .lead { margin: 8px 0 24px; color: var(--sm-text-secondary); }
    form { display: grid; gap: 16px; }
    .hint { color: var(--sm-text-secondary); }
    .code { letter-spacing: 0.4em; font-size: 20px; text-align: center; }
    .notice { margin: 0; color: var(--sm-forest); }
    .switch { margin: 16px 0 0; text-align: center; }
    .sm-button { width: 100%; box-sizing: border-box; text-align: center; }
  `,
})
export class ForgotPasswordPage {
  readonly #http = inject(HttpClient);
  readonly #api = inject(API_CONFIG);

  readonly loginPath = (() => {
    const portal = inject(ActivatedRoute).snapshot.data['portal'];
    if (portal === ROLES.provider) return '/service-provider/login';
    if (portal === ROLES.administrator) return '/admin/login';
    return '/login';
  })();

  email = '';
  code = '';
  password = '';
  confirm = '';

  readonly step = signal<Step>('email');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  #challengeId: string | null = null;
  #resetToken: string | null = null;

  async sendCode(): Promise<void> {
    if (this.busy()) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim())) {
      return this.error.set('Enter a valid email.');
    }
    if (await this.#requestCode()) this.step.set('code');
  }

  async resend(): Promise<void> {
    if (this.busy()) return;
    if (await this.#requestCode()) this.notice.set('A new code is on its way.');
  }

  async verifyCode(): Promise<void> {
    if (this.busy() || !this.#challengeId) return;
    const code = this.code.trim();
    if (!/^\d{6}$/.test(code)) return this.error.set('Enter the 6-digit code from the email.');

    const result = await this.#post<RecoveryToken>('verify-recovery-otp', {
      challengeId: this.#challengeId,
      code,
    });
    if (result?.resetToken) {
      this.#resetToken = result.resetToken;
      this.step.set('password');
    }
  }

  async resetPassword(): Promise<void> {
    if (this.busy() || !this.#resetToken) return;
    if (this.password.length < 8) return this.error.set('Password must be at least 8 characters.');
    if (this.password !== this.confirm) return this.error.set('Passwords do not match.');

    const done = await this.#post<unknown>('reset-password', {
      resetToken: this.#resetToken,
      newPassword: this.password,
      confirmPassword: this.confirm,
    });
    if (done !== null) {
      this.#resetToken = null;
      this.password = '';
      this.confirm = '';
      this.step.set('done');
    }
  }

  async #requestCode(): Promise<boolean> {
    const result = await this.#post<RecoveryChallenge>('forgot-password', {
      email: this.email.trim(),
    });
    if (!result?.challengeId) return false;
    this.#challengeId = result.challengeId;
    this.code = '';
    return true;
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
      return 'Password reset is temporarily unavailable. Please try again later.';
    }
    if (operation === 'verify-recovery-otp' && status === 400) {
      return 'That code is wrong or has expired. Check the email or send a new code.';
    }
    if (operation === 'reset-password' && status === 400) {
      return 'This password could not be used. Choose a less common password, or start again if the code expired.';
    }
    return title || 'Something went wrong. Please try again.';
  }
}
