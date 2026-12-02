import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ROLES } from '../../../core/models/auth.models';
import { AuthService } from '../../../core/services/auth.service';

// Shows the signed-in user and ends the session (server-side revoke + local clear).
@Component({
  selector: 'sm-sign-out-button',
  template: `
    <span class="user">{{ name() }}</span>
    <button
      class="sm-button sm-button--outline"
      type="button"
      [disabled]="busy()"
      (click)="signOut()"
    >
      Sign out
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--sm-space-3, 12px);
    }
    .user {
      color: var(--sm-text-secondary);
      font-size: var(--sm-type-small, 14px);
      font-weight: 400;
    }
  `,
})
export class SignOutButton {
  readonly #auth = inject(AuthService);
  readonly #router = inject(Router);
  readonly busy = signal(false);
  readonly name = computed(() => {
    const state = this.#auth.currentState();
    return state.status === 'authenticated' ? state.user.fullName : '';
  });

  async signOut(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    // Return to the portal the user signed in to.
    const state = this.#auth.currentState();
    const destination =
      state.status === 'authenticated'
        ? state.user.role === ROLES.administrator
          ? '/admin/login'
          : state.user.role === ROLES.provider
            ? '/service-provider/login'
            : '/login'
        : '/login';
    try {
      // AuthService clears the local session before contacting the server, so the
      // user is signed out locally even if the revoke request fails.
      await this.#auth.logout();
    } finally {
      this.busy.set(false);
      await this.#router.navigateByUrl(destination);
    }
  }
}
