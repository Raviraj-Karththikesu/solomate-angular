import { HttpClient } from '@angular/common/http';
import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { API_CONFIG, buildApiUrl } from '../../core/config/api.config';
import { normalizeHttpError } from '../../core/services/http-error';

interface Challenge {
  readonly challengeId: string;
  readonly usesEmailLink?: boolean;
}

/**
 * Shown on sign-in when the password is right but the email was never verified.
 * Sends the verification email again and takes the 6-digit code (or, where the
 * server sends links, says to open the link). Emits once the email is verified.
 */
@Component({
  selector: 'sm-verify-email-panel',
  imports: [FormsModule],
  template: `
    <section class="verify" aria-labelledby="verify-heading">
      <h2 id="verify-heading">Verify your email to sign in</h2>
      <p>Your password is correct, but <strong>{{ email() }}</strong> is not verified yet.</p>

      @if (sent()) {
        @if (challenge()?.usesEmailLink) {
          <p class="notice" role="status">
            Open the link in the email we sent, then sign in here. Check your spam folder too.
          </p>
        } @else {
          <p class="notice" role="status">
            Enter the 6-digit code from the email. Check your spam folder too.
          </p>
          <form (ngSubmit)="verify()" novalidate>
            <label class="sm-label" for="verify-code">Verification code</label>
            <input id="verify-code" class="sm-control" name="code" inputmode="numeric"
              autocomplete="one-time-code" maxlength="6" [(ngModel)]="code" [disabled]="busy()" />
            <button id="verify-submit" class="sm-button" type="submit" [disabled]="busy()">
              {{ busy() ? 'Please wait…' : 'Verify and sign in' }}
            </button>
          </form>
        }
      }

      @if (error()) {
        <p class="sm-field-error" role="alert">{{ error() }}</p>
      }

      <button id="verify-send" class="sm-button sm-button--outline" type="button"
        (click)="send()" [disabled]="busy()">
        {{ sent() ? 'Send again' : 'Send verification email' }}
      </button>
    </section>
  `,
  styles: `
    .verify { display: grid; gap: 12px; margin-top: 16px; padding: 16px;
      border: 1px solid var(--sm-border); border-radius: 12px; }
    form { display: grid; gap: 12px; }
    h2 { margin: 0; font-size: 1.1rem; }
    p { margin: 0; }
    strong { overflow-wrap: anywhere; }
    .notice { color: var(--sm-forest); }
    .sm-button { width: 100%; }
  `,
})
export class VerifyEmailPanel {
  readonly email = input.required<string>();
  readonly verified = output<void>();

  readonly #http = inject(HttpClient);
  readonly #api = inject(API_CONFIG);

  code = '';
  readonly challenge = signal<Challenge | null>(null);
  readonly sent = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  async send(): Promise<void> {
    const result = await this.#post<Challenge>('resend-verification', { email: this.email() });
    if (!result) return;
    this.code = '';
    this.challenge.set(result);
    this.sent.set(true);
  }

  async verify(): Promise<void> {
    const challenge = this.challenge();
    const code = this.code.trim();
    if (!challenge) return;
    if (!/^\d{6}$/.test(code)) return this.error.set('Enter the 6-digit code from the email.');
    const done = await this.#post<unknown>('verify-email', {
      challengeId: challenge.challengeId,
      code,
    });
    if (done) this.verified.emit();
  }

  async #post<T>(operation: string, body: object): Promise<T | null> {
    if (this.busy()) return null;
    this.busy.set(true);
    this.error.set(null);
    try {
      const url = buildApiUrl(this.#api, 'auth', operation);
      return (await firstValueFrom(this.#http.post<T>(url, body))) ?? ({} as T);
    } catch (error) {
      const status = normalizeHttpError(error).status;
      this.error.set(
        status === 429
          ? 'Too many attempts. Please wait a few minutes and try again.'
          : operation === 'verify-email' && status !== null && status >= 400 && status < 500
            ? 'That code is wrong or has expired. Check the email or send a new one.'
            : 'The service is unavailable right now. Please try again later.',
      );
      return null;
    } finally {
      this.busy.set(false);
    }
  }
}
