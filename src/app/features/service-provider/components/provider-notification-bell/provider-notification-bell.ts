import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';

import { API_CONFIG, buildApiUrl } from '../../../../core/config/api.config';
import { AuthService } from '../../../../core/services/auth.service';
import { ROLES } from '../../../../core/models/auth.models';
import { ProviderChatService } from '../../services/provider-chat.service';
import type { ProviderNotification } from '../../pages/notifications/notifications';

const POLL_MS = 30_000;
const SEEN_KEY = 'sm.provider.notifications.seen.';

/**
 * The provider portal's bell: unread traveler messages plus review updates the provider
 * has not seen yet (remembered in this browser). Polls every 30 seconds and, when the
 * provider allowed it, shows a desktop alert for new traveler messages.
 */
@Component({
  selector: 'sm-provider-notification-bell',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'open.set(false)' },
  template: `
@if (enabled()) {
  <div class="bell-wrap">
    <button type="button" class="bell" id="provider-bell"
            [attr.aria-expanded]="open()" aria-controls="provider-notifications"
            [attr.aria-label]="count() ? count() + ' new notifications' : 'Notifications'"
            (click)="toggle()">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>
      </svg>
      @if (count() > 0) {
        <span class="count" id="provider-bell-count">{{ count() > 99 ? '99+' : count() }}</span>
      }
    </button>

    @if (open()) {
      <section class="panel" id="provider-notifications" aria-label="Notifications">
        <header class="panel-head">
          <strong>Notifications</strong>
          @if (canAskDesktop()) {
            <button type="button" class="link" (click)="askDesktop()">Turn on desktop alerts</button>
          }
        </header>
        @if (chat.unread().messages > 0) {
          <button type="button" class="item new" (click)="go('/service-provider/messages')">
            <span class="title">{{ chat.unread().messages }} unread message{{ chat.unread().messages === 1 ? '' : 's' }}</span>
            <span class="detail">From {{ chat.unread().conversations }} traveler{{ chat.unread().conversations === 1 ? '' : 's' }}. Open Messages to reply.</span>
          </button>
        }
        @if (items().length === 0 && chat.unread().messages === 0) {
          <p class="empty">No notifications yet.</p>
        }
        <ul>
          @for (item of items(); track item.id) {
            <li>
              <button type="button" class="item" [class.new]="isNew(item, highlightSince())" (click)="go(link(item))">
                <span class="title">{{ item.title }}</span>
                <span class="detail">{{ item.message }}</span>
                <span class="when">{{ item.createdAt | date: 'd MMM, HH:mm' }}</span>
              </button>
            </li>
          }
        </ul>
        <button type="button" class="all" (click)="go('/service-provider/notifications')">See all notifications</button>
      </section>
    }
  </div>
}
`,
  styles: `
    .bell-wrap { position: relative; }
    .bell {
      position: relative; display: grid; place-items: center;
      inline-size: 2.6rem; block-size: 2.6rem;
      border: 1px solid var(--sm-border); border-radius: 999px;
      background: var(--sm-surface); color: var(--sm-text); cursor: pointer;
    }
    .bell svg { inline-size: 1.3rem; block-size: 1.3rem; }
    .count {
      position: absolute; inset-block-start: -0.35rem; inset-inline-end: -0.35rem;
      min-inline-size: 1.25rem; padding: 0 0.3rem; border-radius: 999px;
      background: #b3261e; color: #fff; font-size: 0.75rem; line-height: 1.25rem; text-align: center;
    }
    .panel {
      position: absolute; inset-inline-end: 0; inset-block-start: calc(100% + 0.5rem); z-index: 50;
      inline-size: min(24rem, 90vw); max-block-size: 70vh; overflow-y: auto;
      background: var(--sm-surface); border: 1px solid var(--sm-border); border-radius: 12px;
      box-shadow: 0 8px 24px rgb(0 0 0 / 15%);
    }
    .panel-head { display: flex; justify-content: space-between; gap: 0.5rem; padding: 0.75rem; border-block-end: 1px solid var(--sm-border); }
    .link { border: 0; background: none; color: var(--sm-action); cursor: pointer; font: inherit; text-decoration: underline; }
    ul { list-style: none; margin: 0; padding: 0; }
    .item, .all {
      display: grid; gap: 0.15rem; inline-size: 100%; padding: 0.65rem 0.75rem;
      border: 0; border-block-end: 1px solid var(--sm-border); background: transparent;
      color: inherit; font: inherit; text-align: start; cursor: pointer;
    }
    .item:hover, .all:hover { background: var(--sm-sage); }
    .item.new { background: #eef7f1; }
    .all { color: var(--sm-action); text-align: center; font-weight: 600; border-block-end: 0; }
    .title { font-weight: 600; }
    .detail, .when { color: var(--sm-text-secondary); font-size: 0.85rem; }
    .empty { padding: 0.75rem; margin: 0; }
  `
})
export class ProviderNotificationBell implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly chat = inject(ProviderChatService);

  protected readonly enabled = signal(false);
  protected readonly open = signal(false);
  protected readonly items = signal<readonly ProviderNotification[]>([]);
  protected readonly seenAt = signal(0);
  protected readonly highlightSince = signal(0);

  /** Review updates since the provider last opened the list (messages are counted by the server). */
  private readonly unseenReviews = computed(
    () => this.items().filter(i => i.kind !== 'message' && this.isNew(i, this.seenAt())).length
  );

  protected readonly count = computed(() => this.chat.unread().messages + this.unseenReviews());

  private providerId: string | null = null;
  private lastUnread = -1;

  ngOnInit(): void {
    const session = this.auth.currentState();
    if (session.status !== 'authenticated' || session.user.role !== ROLES.provider) {
      return;
    }

    this.providerId = session.user.userId;
    this.enabled.set(true);
    this.seenAt.set(this.readSeen());
    this.refresh();
    const timer = setInterval(() => this.refresh(), POLL_MS);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  protected toggle(): void {
    if (this.open()) {
      this.open.set(false);
      return;
    }

    this.highlightSince.set(this.seenAt());
    this.open.set(true);
    const now = Date.now();
    this.seenAt.set(now);
    this.writeSeen(now);
  }

  protected go(link: string): void {
    this.open.set(false);
    void this.router.navigateByUrl(link);
  }

  protected link(item: ProviderNotification): string {
    if (item.kind === 'message') return `/service-provider/messages/${item.targetId}`;
    if (item.kind === 'listing') return `/service-provider/my-listings/${item.targetId}`;
    return '/service-provider/business-profile';
  }

  protected isNew(item: ProviderNotification, since: number): boolean {
    return Date.parse(item.createdAt) > since;
  }

  protected canAskDesktop(): boolean {
    return typeof Notification !== 'undefined' && Notification.permission === 'default';
  }

  protected askDesktop(): void {
    if (typeof Notification === 'undefined') return;
    void Notification.requestPermission();
  }

  private refresh(): void {
    try {
      this.refreshChat();
    } catch {
      // No API configured (tests, misconfigured deployment): the bell stays quiet.
    }

    let url: string;
    try {
      url = buildApiUrl(this.config, 'v1', 'provider', 'notifications');
    } catch {
      return;
    }
    this.http.get<readonly ProviderNotification[]>(url, { params: { take: 20 } }).subscribe({
      next: items => this.items.set(items.slice(0, 20)),
      error: () => undefined
    });
  }

  private refreshChat(): void {
    this.chat.refreshUnread().subscribe({
      next: unread => {
        if (this.lastUnread >= 0 && unread.messages > this.lastUnread) {
          this.desktopAlert(unread.messages - this.lastUnread);
        }
        this.lastUnread = unread.messages;
      },
      error: () => undefined
    });
  }

  private desktopAlert(newMessages: number): void {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !document.hidden) return;
    try {
      const alert = new Notification('SoloMate: new message', {
        body: newMessages === 1 ? 'A traveler sent you a message.' : `Travelers sent you ${newMessages} new messages.`,
        tag: 'sm-provider-messages'
      });
      alert.onclick = () => {
        window.focus();
        void this.router.navigateByUrl('/service-provider/messages');
        alert.close();
      };
    } catch {
      // Some browsers only allow alerts from a service worker; the badge still shows.
    }
  }

  private readSeen(): number {
    try {
      const value = Number(localStorage.getItem(SEEN_KEY + this.providerId));
      return Number.isFinite(value) && value > 0 ? value : Date.now() - 7 * 24 * 3600 * 1000;
    } catch {
      return 0;
    }
  }

  private writeSeen(value: number): void {
    try {
      localStorage.setItem(SEEN_KEY + this.providerId, String(value));
    } catch {
      // Private browsing: the count simply resets next time.
    }
  }
}
