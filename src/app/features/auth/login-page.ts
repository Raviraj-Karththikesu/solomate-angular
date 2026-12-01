import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ROLES } from '../../core/models/auth.models';
import { AuthService } from '../../core/services/auth.service';

export const HOME_BY_ROLE = {
  [ROLES.administrator]: '/admin',
  [ROLES.provider]: '/service-provider',
} as const;

@Component({
  selector: 'sm-login-page',
  imports: [FormsModule],
  template: `
    <main class="login sm-theme">
      <section class="panel" aria-labelledby="login-heading">
        <p class="brand">SoloMate</p>
        <h1 id="login-heading">Sign in</h1>
        <p class="lead">Administrators and service providers sign in here.</p>

        <form (ngSubmit)="submit()" novalidate>
          <div class="sm-field">
            <label class="sm-label" for="login-email">Email</label>
            <input
              id="login-email"
              class="sm-control"
              type="email"
              name="email"
              autocomplete="username"
              required
              [(ngModel)]="email"
              [disabled]="busy()"
            />
          </div>

          <div class="sm-field">
            <label class="sm-label" for="login-password">Password</label>
            <input
              id="login-password"
              class="sm-control"
              type="password"
              name="password"
              autocomplete="current-password"
              required
              [(ngModel)]="password"
              [disabled]="busy()"
            />
          </div>

          @if (error()) {
            <p class="sm-field-error" role="alert">{{ error() }}</p>
          }

          <button class="sm-button" type="submit" [disabled]="busy()">
            {{ busy() ? 'Signing in…' : 'Sign in' }}
          </button>
        </form>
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
    .sm-button {
      width: 100%;
    }
  `,
})
export class LoginPage {
  readonly #auth = inject(AuthService);
  readonly #router = inject(Router);

  email = '';
  password = '';
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    const state = this.#auth.currentState();
    if (state.status === 'authenticated') {
      void this.#router.navigateByUrl(HOME_BY_ROLE[state.user.role]);
    }
  }

  async submit(): Promise<void> {
    if (this.busy()) return;
    const email = this.email.trim();
    if (!email || !this.password) {
      this.error.set('Enter your email and password.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      const result = await this.#auth.login({ email, password: this.password });
      if (result.ok) {
        // The page is destroyed by the navigation below; mutating the bound
        // password here would trip dev-mode change detection (NG0100), whose
        // error message echoes the old value to the console.
        const state = this.#auth.currentState();
        if (state.status === 'authenticated') {
          await this.#router.navigateByUrl(HOME_BY_ROLE[state.user.role]);
        }
        return;
      }
      this.error.set(this.#message(result));
    } finally {
      this.busy.set(false);
    }
  }

  #message(result: Exclude<Awaited<ReturnType<AuthService['login']>>, { ok: true }>): string {
    switch (result.reason) {
      case 'dependency-unavailable':
        return 'Sign-in is temporarily unavailable. Please try again later.';
      case 'invalid-session':
        // Valid credentials, but not a web role (e.g. a traveler account) or a malformed session.
        return 'This account cannot sign in to the SoloMate web portal.';
      case 'request-failed':
        return result.error.status === 401
          ? 'Invalid email or password.'
          : result.error.title;
      default:
        return 'Sign-in could not be completed. Please try again.';
    }
  }
}
