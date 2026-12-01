import { DestroyRef, Injectable, effect, inject } from '@angular/core';
import { AuthService } from './auth.service';

// Renew this long before the access token (15 minutes) expires.
export const REFRESH_LEAD_MS = 60_000;

// Keeps a signed-in session alive by rotating tokens shortly before the access
// token expires. AuthService already shares one exchange between callers and
// clears the session when the server rejects the refresh.
@Injectable({ providedIn: 'root' })
export class AuthKeepAlive {
  readonly #auth = inject(AuthService);
  #timer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      const state = this.#auth.state();
      clearTimeout(this.#timer);
      this.#timer = undefined;
      if (state.status !== 'authenticated') return;
      const deadline = Math.min(state.accessTokenExpiresAt, state.refreshTokenExpiresAt);
      const delay = Math.max(0, deadline - REFRESH_LEAD_MS - Date.now());
      this.#timer = setTimeout(() => void this.#auth.refresh(), Math.min(delay, 2_147_483_647));
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.#timer));
  }
}
