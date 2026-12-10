import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  OnInit,
  computed,
  inject,
  signal
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';

import { AuthService } from '../../../core/services/auth.service';
import { ROLES } from '../../../core/models/auth.models';
import { AdminNotificationsService, type AdminNotification } from './admin-notifications.service';

const POLL_MS = 30_000;
const SEEN_KEY = 'sm.admin.notifications.seen.';

/**
 * The admin site's notification bell. Polls the feed every 30 seconds, shows an
 * unread count since the administrator last opened the list, and raises a
 * desktop alert for urgent help requests when the administrator allowed it.
 * "Seen" is remembered in this browser, per administrator.
 */
@Component({
  selector: 'sm-admin-notification-bell',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'open.set(false)' },
  template: `
@if (enabled()) {
  <div class="bell-wrap">
    <button type="button" class="bell" id="admin-bell"
            [attr.aria-expanded]="open()" aria-controls="admin-notifications"
            [attr.aria-label]="unread() ? unread() + ' new notifications' : 'Notifications'"
            (click)="toggle()">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>
      </svg>
      @if (unread() > 0) {
        <span class="count" [class.urgent]="hasUrgentUnread()" id="admin-bell-count">{{ unread() > 99 ? '99+' : unread() }}</span>
      }
    </button>

    @if (open()) {
      <section class="panel" id="admin-notifications" aria-label="Notifications">
        <header class="panel-head">
          <strong>Notifications</strong>
          @if (canAskDesktop()) {
            <button type="button" class="link" (click)="askDesktop()">Turn on desktop alerts</button>
          }
        </header>
        @if (error()) {
          <p class="empty" role="alert">{{ error() }}</p>
        } @else if (items().length === 0) {
          <p class="empty">Nothing needs your attention in the last 7 days.</p>
        } @else {
          <ul>
            @for (item of items(); track item.key) {
              <li>
                <button type="button" class="item" [class.new]="newSince(item, highlightSince())" [class.urgent]="item.urgent"
                        (click)="go(item)">
                  <span class="title">{{ item.title }}</span>
                  @if (item.detail) { <span class="detail">{{ item.detail }}</span> }
                  <span class="when">{{ item.occurredAt | date: 'd MMM, HH:mm' }}</span>
                </button>
              </li>
            }
          </ul>
        }
      </section>
    }
  </div>
}
`,
  styles: `
    .bell-wrap { position: relative; }
    .bell {
      position: relative; display: grid; place-items: center;
      inline-size: 2.75rem; block-size: 2.75rem;
      border: 1px solid var(--sm-border); border-radius: 999px;
      background: var(--sm-surface); color: var(--sm-text); cursor: pointer;
    }
    .bell svg { inline-size: 1.35rem; block-size: 1.35rem; }
    .count {
      position: absolute; inset-block-start: -0.35rem; inset-inline-end: -0.35rem;
      min-inline-size: 1.25rem; padding: 0 0.3rem; border-radius: 999px;
      background: var(--sm-action, #0b5d3b); color: #fff; font-size: 0.75rem; line-height: 1.25rem; text-align: center;
    }
    .count.urgent { background: #b3261e; }
    .panel {
      position: absolute; inset-inline-end: 0; inset-block-start: calc(100% + 0.5rem); z-index: 50;
      inline-size: min(24rem, 90vw); max-block-size: 70vh; overflow-y: auto;
      background: var(--sm-surface); border: 1px solid var(--sm-border); border-radius: var(--sm-radius-control);
      box-shadow: 0 8px 24px rgb(0 0 0 / 15%);
    }
    .panel-head { display: flex; justify-content: space-between; gap: 0.5rem; padding: 0.75rem; border-block-end: 1px solid var(--sm-border); }
    .link { border: 0; background: none; color: var(--sm-action, #0b5d3b); cursor: pointer; font: inherit; text-decoration: underline; }
    ul { list-style: none; margin: 0; padding: 0; }
    .item {
      display: grid; gap: 0.15rem; inline-size: 100%; padding: 0.65rem 0.75rem;
      border: 0; border-block-end: 1px solid var(--sm-border); background: transparent;
      color: inherit; font: inherit; text-align: start; cursor: pointer;
    }
    .item:hover { background: var(--sm-surface-muted, #f2f5f3); }
    .item.new { background: #eef7f1; }
    .item.urgent { border-inline-start: 4px solid #b3261e; }
    .title { font-weight: 600; }
    .detail, .when { color: var(--sm-text-secondary); font-size: 0.85rem; font-weight: 400; }
    .empty { padding: 0.75rem; margin: 0; }
  `
})
export class AdminNotificationBell implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly injector = inject(Injector);
  /** Resolved only for a signed-in administrator, so other layouts and tests need no HTTP setup. */
  private service?: AdminNotificationsService;
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly enabled = signal(false);
  protected readonly open = signal(false);
  protected readonly items = signal<readonly AdminNotification[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly seenAt = signal(0);
  /** While the list is open: what was unseen when it was opened stays highlighted. */
  protected readonly highlightSince = signal(0);

  protected readonly unread = computed(() => this.items().filter(i => this.isNew(i)).length);
  protected readonly hasUrgentUnread = computed(() => this.items().some(i => i.urgent && this.isNew(i)));

  /** Urgent items already announced with a desktop alert in this tab. */
  private readonly alerted = new Set<string>();

  ngOnInit(): void {
    const admin = this.adminId();
    if (admin === null) {
      return;
    }

    this.service = this.injector.get(AdminNotificationsService);
    this.enabled.set(true);
    this.seenAt.set(this.readSeen(admin));
    this.refresh();
    const timer = setInterval(() => this.refresh(), POLL_MS);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  protected isNew(item: AdminNotification): boolean {
    return this.newSince(item, this.seenAt());
  }

  protected newSince(item: AdminNotification, since: number): boolean {
    return new Date(item.occurredAt).getTime() > since;
  }

  protected toggle(): void {
    const opening = !this.open();
    this.open.set(opening);
    if (opening) {
      this.highlightSince.set(this.seenAt());
      this.markSeen();
    }
  }

  protected go(item: AdminNotification): void {
    this.open.set(false);
    void this.router.navigateByUrl(item.link);
  }

  protected canAskDesktop(): boolean {
    return typeof Notification !== 'undefined' && Notification.permission === 'default';
  }

  protected askDesktop(): void {
    if (typeof Notification !== 'undefined') {
      void Notification.requestPermission();
    }
  }

  private adminId(): string | null {
    const session = this.auth.currentState();

    return session.status === 'authenticated' && session.user.role === ROLES.administrator
      ? session.user.userId
      : null;
  }

  private refresh(): void {
    if (this.adminId() === null) {
      this.enabled.set(false);
      return;
    }
    this.service?.list().subscribe({
      next: items => {
        this.items.set(items);
        this.error.set(null);
        this.announce(items);
      },
      error: () => this.error.set('Notifications could not be loaded.')
    });
  }

  /** Desktop alert for urgent help requests the administrator has not seen yet. */
  private announce(items: readonly AdminNotification[]): void {
    const fresh = items.filter(i => i.urgent && this.isNew(i) && !this.alerted.has(i.key));
    for (const item of fresh) {
      this.alerted.add(item.key);
    }
    if (fresh.length === 0 || typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      return;
    }

    const first = fresh[0];
    const alert = new Notification(fresh.length === 1 ? first.title : `${fresh.length} urgent help requests`, {
      body: first.detail ?? 'Open the Help Me monitor.',
      tag: 'solomate-admin-help'
    });
    alert.onclick = () => {
      window.focus();
      void this.router.navigateByUrl(first.link);
    };
  }

  private markSeen(): void {
    const admin = this.adminId();
    const latest = Math.max(Date.now(), ...this.items().map(i => new Date(i.occurredAt).getTime()));
    this.seenAt.set(latest);
    if (admin !== null) {
      try {
        localStorage.setItem(SEEN_KEY + admin, String(latest));
      } catch {
        // Private browsing can refuse storage; the count then resets on reload.
      }
    }
  }

  private readSeen(admin: string): number {
    try {
      const value = Number(localStorage.getItem(SEEN_KEY + admin));
      return Number.isFinite(value) ? value : 0;
    } catch {
      return 0;
    }
  }
}
