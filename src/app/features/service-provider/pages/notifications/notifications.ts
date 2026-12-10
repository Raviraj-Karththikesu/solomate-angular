import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';

import { API_CONFIG, buildApiUrl } from '../../../../core/config/api.config';

/** One review update for the signed-in provider (newest first from the server). */
export interface ProviderNotification {
  readonly id: string;
  readonly kind: 'profile' | 'listing' | 'message';
  readonly targetId: string;
  readonly title: string;
  readonly decision: string;
  readonly message: string;
  readonly createdAt: string;
}

/**
 * Review updates for this provider's business profile and listings. The server
 * returns only records addressed to the signed-in provider; internal reviewer
 * notes are never included.
 */
@Component({
  selector: 'app-provider-notifications',
  standalone: true,
  imports: [RouterLink, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './notifications.html',
  styleUrl: './notifications.scss'
})
export class ProviderNotifications implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);

  protected readonly items = signal<readonly ProviderNotification[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly selectedId = signal<string | null>(null);

  protected readonly selected = computed(
    () => this.items().find(item => item.id === this.selectedId()) ?? null
  );

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    let url: string;
    try {
      url = buildApiUrl(this.config, 'v1', 'provider', 'notifications');
    } catch {
      this.loading.set(false);
      this.failed.set(true);
      return;
    }

    this.loading.set(true);
    this.failed.set(false);
    this.http.get<readonly ProviderNotification[]>(url).subscribe({
      next: items => {
        this.items.set(items);
        this.loading.set(false);
        if (!items.some(item => item.id === this.selectedId())) {
          this.selectedId.set(items[0]?.id ?? null);
        }
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      }
    });
  }

  protected select(item: ProviderNotification): void {
    this.selectedId.set(item.id);
  }

  /** Where the related record can be opened in the portal. */
  protected link(item: ProviderNotification): string {
    if (item.kind === 'message') return `/service-provider/messages/${item.targetId}`;
    return item.kind === 'listing'
      ? `/service-provider/my-listings/${item.targetId}`
      : '/service-provider/business-profile';
  }

  protected linkLabel(item: ProviderNotification): string {
    if (item.kind === 'message') return 'Open conversation';
    return item.kind === 'listing' ? 'Open listing' : 'Open business profile';
  }

  protected tone(decision: string): 'good' | 'warn' | 'bad' | 'info' {
    const d = decision.toLowerCase();
    if (d === 'message') return 'info';
    if (d.includes('approv')) return 'good';
    if (d.includes('change')) return 'warn';
    return 'bad';
  }
}
