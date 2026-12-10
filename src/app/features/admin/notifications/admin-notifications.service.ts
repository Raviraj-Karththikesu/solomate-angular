import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { defer } from 'rxjs';

import { API_CONFIG, buildApiUrl } from '../../../core/config/api.config';
import { AuthService } from '../../../core/services/auth.service';
import { ROLES } from '../../../core/models/auth.models';

export type AdminNotificationKind =
  | 'help_request'
  | 'report'
  | 'provider_review'
  | 'listing_review'
  | 'support_message';

/** Something that needs an administrator's attention. */
export interface AdminNotification {
  readonly key: string;
  readonly kind: AdminNotificationKind | string;
  readonly title: string;
  readonly detail: string | null;
  readonly occurredAt: string;
  readonly link: string;
  readonly urgent: boolean;
}

/** Admin notification feed. Administrator session only; the server enforces it again. */
@Injectable({ providedIn: 'root' })
export class AdminNotificationsService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);
  private readonly auth = inject(AuthService);

  /** The signed-in administrator's id, or null when no administrator is signed in. */
  adminId(): string | null {
    const session = this.auth.currentState();

    return session.status === 'authenticated' && session.user.role === ROLES.administrator
      ? session.user.userId
      : null;
  }

  list() {
    return defer(() => {
      if (this.adminId() === null) {
        throw new Error('Administrator session required.');
      }

      return this.http.get<readonly AdminNotification[]>(
        buildApiUrl(this.config, 'v1', 'admin', 'notifications')
      );
    });
  }
}
