import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { defer } from 'rxjs';

import { API_CONFIG, buildApiUrl } from '../../../core/config/api.config';
import { AuthService } from '../../../core/services/auth.service';
import { ROLES } from '../../../core/models/auth.models';

export interface AdminHelpPerson {
  readonly userId: string;
  readonly name: string;
}

/** A help request as the read-only admin monitor shows it. */
export interface AdminHelpRequest {
  readonly requestId: string;
  readonly status: string;
  readonly isActive: boolean;
  readonly category: string;
  readonly urgency: string;
  readonly details: string;
  readonly requester: AdminHelpPerson;
  readonly helper: AdminHelpPerson | null;
  readonly assignmentStatus: string | null;
  readonly matchingRound: number;
  readonly pendingOffers: number;
  readonly locationLabel: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly completedAt: string | null;
  readonly cancelledAt: string | null;
}

export interface AdminHelpPage {
  readonly items: readonly AdminHelpRequest[];
  readonly totalCount: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface AdminHelpDetail {
  readonly request: AdminHelpRequest;
  readonly events: readonly {
    readonly occurredAt: string;
    readonly action: string;
    readonly status: string;
    readonly reason: string | null;
  }[];
  readonly offers: readonly {
    readonly helper: AdminHelpPerson;
    readonly status: string;
    readonly matchingRound: number;
    readonly createdAt: string;
    readonly respondedAt: string | null;
  }[];
}

export type AdminHelpState = 'active' | 'closed' | 'all';

/** Read-only Help Me monitor. Administrator session only; the server enforces it again. */
@Injectable({ providedIn: 'root' })
export class AdminHelpService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);
  private readonly auth = inject(AuthService);

  private requireAdmin(): void {
    const session = this.auth.currentState();
    if (session.status !== 'authenticated' || session.user.role !== ROLES.administrator) {
      throw new Error('Administrator session required.');
    }
  }

  private url(...segments: string[]): string {
    return buildApiUrl(this.config, 'v1', 'admin', 'help-requests', ...segments);
  }

  list(state: AdminHelpState, page = 1, pageSize = 50) {
    return defer(() => {
      this.requireAdmin();
      const params = new HttpParams().set('state', state).set('page', page).set('pageSize', pageSize);

      return this.http.get<AdminHelpPage>(this.url(), { params });
    });
  }

  get(id: string) {
    return defer(() => {
      this.requireAdmin();

      return this.http.get<AdminHelpDetail>(this.url(id));
    });
  }
}
