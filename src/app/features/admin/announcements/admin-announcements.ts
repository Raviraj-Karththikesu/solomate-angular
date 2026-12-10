import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';

import { Button } from '../../../shared/directives/button';
import {
  ANNOUNCEMENT_MAX_LENGTH,
  AdminAnnouncementsService,
  type AdminAnnouncement
} from './admin-announcements.service';

/**
 * Send a short message to every active traveler's in-app notification inbox
 * (no push). The traveler app shows the text as it is.
 */
@Component({
  selector: 'sm-admin-announcements',
  imports: [FormsModule, DatePipe, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './admin-announcements.scss',
  template: `
<section class="sm-stack">
  <header class="sm-section-header">
    <h1 class="sm-section-heading">Announcements</h1>
    <p class="sm-secondary-text">
      A message for every active traveler. It appears in their in-app notifications
      the next time they open the app. It is not sent as a phone push notification.
    </p>
  </header>

  <form class="sm-card compose" (ngSubmit)="confirming.set(true)" aria-label="New announcement">
    <label class="field" for="announcement-message">
      <span>Message</span>
      <textarea id="announcement-message" name="message" rows="4"
                [maxLength]="max" [ngModel]="message()" (ngModelChange)="message.set($event); result.set(null)"
                [disabled]="sending()"></textarea>
    </label>
    <p class="sm-secondary-text counter">{{ trimmed().length }} / {{ max }}</p>

    @if (!confirming()) {
      <div class="actions">
        <button smButton type="submit" id="announcement-review" [disabled]="!canSend()">Send to all travelers</button>
      </div>
    } @else {
      <div class="confirm" role="alertdialog" aria-labelledby="announcement-confirm-text">
        <p id="announcement-confirm-text"><strong>Send this to every active traveler?</strong> It cannot be taken back.</p>
        <div class="actions">
          <button smButton type="button" id="announcement-send" (click)="send()" [disabled]="sending()">
            {{ sending() ? 'Sending...' : 'Yes, send' }}
          </button>
          <button smButton="outline" type="button" (click)="confirming.set(false)" [disabled]="sending()">Cancel</button>
        </div>
      </div>
    }

    @if (result()) {
      <p class="result" role="status">{{ result() }}</p>
    }
    @if (sendError()) {
      <p class="error" role="alert">{{ sendError() }}</p>
    }
  </form>

  <section class="sm-card" aria-label="Sent announcements">
    <h2 class="list-title">Sent</h2>
    @if (loadError()) {
      <p class="error" role="alert">{{ loadError() }}</p>
    } @else if (items().length === 0) {
      <p id="announcements-empty" class="sm-secondary-text">No announcements yet.</p>
    } @else {
      <ul class="sent-list">
        @for (item of items(); track item.announcementId) {
          <li class="sent-item">
            <p class="sent-message">{{ item.message }}</p>
            <p class="sm-secondary-text">
              {{ item.sentAt | date: 'medium' }} · {{ item.recipients }} traveler{{ item.recipients === 1 ? '' : 's' }}
              · {{ item.read }} read
            </p>
          </li>
        }
      </ul>
    }
  </section>
</section>
`
})
export class AdminAnnouncements implements OnInit {
  private readonly service = inject(AdminAnnouncementsService);

  protected readonly max = ANNOUNCEMENT_MAX_LENGTH;
  protected readonly message = signal('');
  protected readonly trimmed = computed(() => this.message().trim());
  protected readonly canSend = computed(() => this.trimmed().length > 0 && this.trimmed().length <= this.max);
  protected readonly confirming = signal(false);
  protected readonly sending = signal(false);
  protected readonly result = signal<string | null>(null);
  protected readonly sendError = signal<string | null>(null);
  protected readonly items = signal<readonly AdminAnnouncement[]>([]);
  protected readonly loadError = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.service.list().subscribe({
      next: items => {
        this.items.set(items);
        this.loadError.set(null);
      },
      error: () => this.loadError.set('Could not load announcements. Try again.')
    });
  }

  protected send(): void {
    if (!this.canSend() || this.sending()) return;
    this.sending.set(true);
    this.sendError.set(null);
    this.service.send(this.trimmed()).subscribe({
      next: sent => {
        this.sending.set(false);
        this.confirming.set(false);
        this.message.set('');
        this.result.set(`Sent to ${sent.recipients} traveler${sent.recipients === 1 ? '' : 's'}.`);
        this.load();
      },
      error: (error: unknown) => {
        this.sending.set(false);
        this.confirming.set(false);
        const status = error instanceof HttpErrorResponse ? error.status : 0;
        this.sendError.set(
          status === 409 ? 'This message was already sent in the last 10 minutes.'
            : status === 400 ? 'The message is empty, too long, or has characters that are not allowed.'
            : 'Could not send the announcement. Check the list below before trying again.'
        );
        this.load();
      }
    });
  }
}
