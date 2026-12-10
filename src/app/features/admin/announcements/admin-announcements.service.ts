import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { defer } from 'rxjs';

import { API_CONFIG, buildApiUrl } from '../../../core/config/api.config';
import { AuthService } from '../../../core/services/auth.service';
import { ROLES } from '../../../core/models/auth.models';

/** Same limit the server enforces. */
export const ANNOUNCEMENT_MAX_LENGTH = 240;

export interface AdminAnnouncement {
  readonly announcementId: string;
  readonly message: string;
  readonly sentBy: string | null;
  readonly sentAt: string;
  /** Travelers whose inbox received it. */
  readonly recipients: number;
  /** Recipients who have opened or cleared it. */
  readonly read: number;
}

/** Announcements to every traveler's in-app notification inbox. */
@Injectable({ providedIn: 'root' })
export class AdminAnnouncementsService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);
  private readonly auth = inject(AuthService);

  private requireAdmin(): void {
    const session = this.auth.currentState();
    if (session.status !== 'authenticated' || session.user.role !== ROLES.administrator) {
      throw new Error('Administrator session required.');
    }
  }

  private url(): string {
    return buildApiUrl(this.config, 'v1', 'admin', 'announcements');
  }

  list() {
    return defer(() => {
      this.requireAdmin();

      return this.http.get<AdminAnnouncement[]>(this.url());
    });
  }

  send(message: string) {
    return defer(() => {
      this.requireAdmin();

      return this.http.post<AdminAnnouncement>(this.url(), { message });
    });
  }
}
