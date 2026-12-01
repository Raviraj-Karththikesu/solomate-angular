import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import { ROLES, type AuthState } from '../../../core/models/auth.models';

export const MAX_USER_SEARCH_LENGTH = 80;

@Injectable({ providedIn: 'root' })
export class AdminUserSearch {
  private readonly events = new Subject<{ value: string; session: AuthState }>();
  readonly requests = this.events.asObservable();

  publish(input: string, session: AuthState): void {
    const value = input.trim();
    if (session.status !== 'authenticated' || session.user.role !== ROLES.administrator ||
        !value || value.length > MAX_USER_SEARCH_LENGTH) return;
    this.events.next({ value, session });
  }
}
