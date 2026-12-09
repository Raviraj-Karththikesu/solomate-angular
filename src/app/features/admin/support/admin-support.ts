import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { interval } from 'rxjs';

import { normalizeHttpError } from '../../../core/services/http-error';
import { Button } from '../../../shared/directives/button';
import { EmptyState } from '../../../shared/components/empty-state/empty-state';
import { LoadingIndicator } from '../../../shared/components/loading-indicator/loading-indicator';
import {
  AdminSupportService,
  type SupportConversation,
  type SupportMessage,
} from './admin-support.service';

/**
 * "Report and Support" inbox: travelers write from the app (Profile → Report and
 * Support) and every administrator answers here, as "SoloMate Support".
 */
@Component({
  selector: 'sm-admin-support',
  imports: [DatePipe, FormsModule, Button, EmptyState, LoadingIndicator],
  templateUrl: './admin-support.html',
  styleUrl: './admin-support.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminSupport {
  private readonly service = inject(AdminSupportService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly thread = viewChild<ElementRef<HTMLElement>>('thread');

  readonly conversations = signal<SupportConversation[] | null>(null);
  readonly selectedId = signal<string | null>(null);
  readonly messages = signal<SupportMessage[]>([]);
  readonly error = signal<string | null>(null);
  readonly sending = signal(false);
  /** Why the last reply failed; stays until the next send or conversation. */
  readonly sendError = signal<string | null>(null);
  draft = '';

  readonly selected = computed(
    () => this.conversations()?.find(c => c.connectionId === this.selectedId()) ?? null,
  );

  constructor() {
    this.loadConversations();
    interval(5000)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.loadConversations();
        const id = this.selectedId();
        if (id) this.loadMessages(id, false);
      });
  }

  open(conversation: SupportConversation): void {
    if (this.selectedId() === conversation.connectionId) return;
    this.selectedId.set(conversation.connectionId);
    this.messages.set([]);
    this.draft = '';
    this.sendError.set(null);
    this.loadMessages(conversation.connectionId, true);
  }

  isTraveler(message: SupportMessage): boolean {
    return message.senderId === this.selected()?.travelerId;
  }

  send(): void {
    const id = this.selectedId();
    const text = this.draft.trim();
    if (!id || !text || this.sending()) return;
    this.sending.set(true);
    this.sendError.set(null);
    this.service
      .reply(id, text)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.draft = '';
          this.sending.set(false);
          this.loadMessages(id, true);
          this.loadConversations();
        },
        error: (e: unknown) => {
          this.sending.set(false);
          const failure = normalizeHttpError(e);
          this.sendError.set(failure.status === 403
            ? "The reply was not sent. This traveler's account may be suspended; reactivate it in User Management to reply."
            : 'The reply was not sent. ' + (failure.title || 'Please try again.'));
        },
      });
  }

  onKey(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.send();
    }
  }

  private loadConversations(): void {
    this.service
      .conversations()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: list => {
          this.conversations.set(list);
          this.error.set(null);
        },
        error: (e: unknown) =>
          this.error.set(normalizeHttpError(e).title || 'Support conversations are unavailable.'),
      });
  }

  private loadMessages(id: string, scroll: boolean): void {
    this.service
      .messages(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: list => {
          if (this.selectedId() !== id) return;
          const grew = list.length !== this.messages().length;
          this.messages.set(list);
          const unread = this.selected()?.unreadCount ?? 0;
          const last = list.at(-1);
          if (last && unread > 0) {
            this.service.markRead(id, last.sequence).subscribe({
              next: () => this.loadConversations(),
              error: () => undefined,
            });
          }
          if (scroll || grew) {
            queueMicrotask(() => {
              const el = this.thread()?.nativeElement;
              if (el) el.scrollTop = el.scrollHeight;
            });
          }
        },
        error: (e: unknown) =>
          this.error.set(normalizeHttpError(e).title || 'Messages could not be loaded.'),
      });
  }
}
