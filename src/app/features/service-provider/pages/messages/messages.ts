import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  inject,
  signal,
  viewChild
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';

import {
  CHAT_IMAGE_TYPES,
  CHAT_MAX_IMAGE_BYTES,
  CHAT_MAX_PDF_BYTES,
  CHAT_PDF_TYPE,
  DETAIL_REQUEST_OPTIONS,
  type DetailRequestOption,
  type ProviderChatConversation,
  type ProviderChatLocation,
  type ProviderChatMessage,
  type ProviderChatSend,
  ProviderChatService,
  mapsLink,
  parseCoordinates
} from '../../services/provider-chat.service';

const REFRESH_MS = 10_000;

/**
 * The business inbox: travelers who contacted this provider from Local Lens. The
 * provider can reply with text, photos, PDFs and locations, and ask for details
 * with one-click questions. Refreshes every 10 seconds.
 */
@Component({
  selector: 'app-provider-messages',
  standalone: true,
  imports: [DatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './messages.html',
  styleUrl: './messages.scss'
})
export class ProviderMessages implements OnInit {
  private readonly chat = inject(ProviderChatService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly thread = viewChild<ElementRef<HTMLElement>>('thread');

  protected readonly detailOptions = DETAIL_REQUEST_OPTIONS;
  protected readonly imageAccept = CHAT_IMAGE_TYPES.join(',');
  protected readonly pdfAccept = CHAT_PDF_TYPE;

  protected readonly conversations = signal<readonly ProviderChatConversation[]>([]);
  protected readonly listLoading = signal(true);
  protected readonly listFailed = signal(false);

  protected readonly selectedId = signal<string | null>(null);
  protected readonly messages = signal<readonly ProviderChatMessage[]>([]);
  protected readonly threadLoading = signal(false);
  protected readonly threadFailed = signal(false);
  protected readonly hasOlder = signal(false);
  private olderCursor: string | null = null;

  protected readonly draft = signal('');
  protected readonly sending = signal(false);
  protected readonly sendError = signal<string | null>(null);

  protected readonly askOpen = signal(false);
  protected readonly locationOpen = signal(false);
  protected readonly locationInput = signal('');
  protected readonly locationLabel = signal('');
  protected readonly locating = signal(false);
  protected readonly locationError = signal<string | null>(null);

  /** Object URLs for image attachments, read with the signed-in session. */
  protected readonly imageUrls = signal<Readonly<Record<string, string>>>({});
  private readonly requestedImages = new Set<string>();

  protected readonly selected = computed(
    () => this.conversations().find(c => c.connectionId === this.selectedId()) ?? null
  );

  protected readonly parsedLocation = computed(() => parseCoordinates(this.locationInput()));

  private threadSub?: Subscription;

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.open(params.get('connectionId'));
    });

    this.loadConversations();
    const timer = setInterval(() => this.refresh(), REFRESH_MS);
    this.destroyRef.onDestroy(() => {
      clearInterval(timer);
      for (const url of Object.values(this.imageUrls())) URL.revokeObjectURL(url);
    });
  }

  protected loadConversations(): void {
    this.listFailed.set(false);
    this.chat.conversations().subscribe({
      next: inbox => {
        this.conversations.set(inbox.conversations);
        this.listLoading.set(false);
      },
      error: () => {
        this.listLoading.set(false);
        this.listFailed.set(true);
      }
    });
  }

  protected choose(conversation: ProviderChatConversation): void {
    void this.router.navigate(['/service-provider/messages', conversation.connectionId]);
  }

  protected isMine(message: ProviderChatMessage): boolean {
    const conversation = this.selected();
    return conversation !== null && message.senderId !== conversation.travelerId;
  }

  protected mapsLink(location: ProviderChatLocation): string {
    return mapsLink(location);
  }

  protected loadOlder(): void {
    const id = this.selectedId();
    if (!id || !this.olderCursor) return;

    this.chat.messages(id, this.olderCursor).subscribe({
      next: page => {
        this.olderCursor = page.nextCursor;
        this.hasOlder.set(page.hasMore && page.nextCursor !== null);
        this.merge(page.messages);
      }
    });
  }

  protected onDraft(event: Event): void {
    this.draft.set((event.target as HTMLTextAreaElement).value);
  }

  protected onDraftKey(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.sendText();
    }
  }

  protected sendText(): void {
    const text = this.draft().trim();
    if (!text) return;
    this.send({ kind: 'Text', text }, () => this.draft.set(''));
  }

  protected ask(option: DetailRequestOption): void {
    this.askOpen.set(false);
    this.send({ kind: 'Text', text: option.text });
  }

  protected toggleAsk(): void {
    this.askOpen.update(open => !open);
    this.locationOpen.set(false);
  }

  protected toggleLocation(): void {
    this.locationOpen.update(open => !open);
    this.askOpen.set(false);
    this.locationError.set(null);
  }

  protected onLocationInput(event: Event): void {
    this.locationInput.set((event.target as HTMLInputElement).value);
    this.locationError.set(null);
  }

  protected onLocationLabel(event: Event): void {
    this.locationLabel.set((event.target as HTMLInputElement).value);
  }

  protected useMyLocation(): void {
    if (!('geolocation' in navigator)) {
      this.locationError.set('This browser cannot share your location. Paste coordinates or a Google Maps link.');
      return;
    }

    this.locating.set(true);
    navigator.geolocation.getCurrentPosition(
      position => {
        this.locating.set(false);
        this.locationInput.set(
          `${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)}`
        );
      },
      () => {
        this.locating.set(false);
        this.locationError.set('Your location is not available. Paste coordinates or a Google Maps link.');
      },
      { enableHighAccuracy: true, timeout: 15_000 }
    );
  }

  protected sendLocation(): void {
    const point = this.parsedLocation();
    if (!point) {
      this.locationError.set('Enter coordinates like 7.2936, 80.6413 or paste a Google Maps link.');
      return;
    }

    const label = this.locationLabel().trim().slice(0, 100);
    this.send({ kind: 'Location', location: { ...point, label: label || null } }, () => {
      this.locationOpen.set(false);
      this.locationInput.set('');
      this.locationLabel.set('');
    });
  }

  protected onFile(event: Event, kind: 'Image' | 'Pdf'): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const id = this.selectedId();
    if (!file || !id) return;

    const problem = kind === 'Image'
      ? (!(CHAT_IMAGE_TYPES as readonly string[]).includes(file.type)
        ? 'Photos must be JPG, PNG or WebP.'
        : file.size > CHAT_MAX_IMAGE_BYTES ? 'Photos can be up to 10 MB.' : null)
      : (file.type !== CHAT_PDF_TYPE
        ? 'Documents must be PDF files.'
        : file.size > CHAT_MAX_PDF_BYTES ? 'PDF files can be up to 10 MB.' : null);
    if (problem) {
      this.sendError.set(problem);
      return;
    }

    this.sending.set(true);
    this.sendError.set(null);
    this.chat.upload(id, kind, file).subscribe({
      next: attachment => this.send({ kind, attachmentIds: [attachment.attachmentId] }),
      error: error => {
        this.sending.set(false);
        this.sendError.set(this.describe(error, kind === 'Image' ? 'The photo could not be uploaded.' : 'The PDF could not be uploaded.'));
      }
    });
  }

  protected openPdf(attachmentId: string, name: string): void {
    this.chat.attachment(attachmentId).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = name || 'document.pdf';
        link.rel = 'noopener';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 30_000);
      },
      error: () => this.sendError.set('The document could not be opened.')
    });
  }

  protected imageUrl(attachmentId: string): string | null {
    const url = this.imageUrls()[attachmentId];
    if (url) return url;

    if (!this.requestedImages.has(attachmentId)) {
      this.requestedImages.add(attachmentId);
      this.chat.attachment(attachmentId).subscribe({
        next: blob => {
          const objectUrl = URL.createObjectURL(blob);
          this.imageUrls.update(urls => ({ ...urls, [attachmentId]: objectUrl }));
        },
        error: () => this.requestedImages.delete(attachmentId)
      });
    }

    return null;
  }

  private open(connectionId: string | null): void {
    this.threadSub?.unsubscribe();
    this.selectedId.set(connectionId);
    this.messages.set([]);
    this.olderCursor = null;
    this.hasOlder.set(false);
    this.threadFailed.set(false);
    this.sendError.set(null);
    this.askOpen.set(false);
    this.locationOpen.set(false);
    if (!connectionId) return;

    this.threadLoading.set(true);
    this.threadSub = this.chat.messages(connectionId).subscribe({
      next: page => {
        this.threadLoading.set(false);
        this.olderCursor = page.nextCursor;
        this.hasOlder.set(page.hasMore && page.nextCursor !== null);
        this.merge(page.messages);
        this.markRead();
        this.scrollToEnd();
      },
      error: () => {
        this.threadLoading.set(false);
        this.threadFailed.set(true);
      }
    });
  }

  private refresh(): void {
    this.chat.conversations().subscribe({
      next: inbox => this.conversations.set(inbox.conversations),
      error: () => undefined
    });

    const id = this.selectedId();
    if (!id || this.threadLoading() || this.threadFailed()) return;

    const last = this.lastSequence();
    const request = last > 0 ? this.chat.messagesAfter(id, last) : this.chat.messages(id);
    request.subscribe({
      next: page => {
        if (this.selectedId() !== id) return;
        const before = this.messages().length;
        this.merge(page.messages);
        if (this.messages().length > before) {
          this.markRead();
          this.scrollToEnd();
        }
      },
      error: () => undefined
    });
  }

  private send(message: ProviderChatSend, onSent?: () => void): void {
    const id = this.selectedId();
    if (!id) return;

    this.sending.set(true);
    this.sendError.set(null);
    this.chat.send(id, message).subscribe({
      next: sent => {
        this.sending.set(false);
        this.merge([sent]);
        onSent?.();
        this.scrollToEnd();
        this.chat.conversations().subscribe({
          next: inbox => this.conversations.set(inbox.conversations),
          error: () => undefined
        });
      },
      error: error => {
        this.sending.set(false);
        this.sendError.set(this.describe(error, 'The message could not be sent.'));
      }
    });
  }

  private markRead(): void {
    const id = this.selectedId();
    const conversation = this.selected();
    const last = this.lastSequence();
    if (!id || last <= 0) return;
    if (conversation && conversation.unreadCount === 0 &&
      !this.messages().some(m => !this.isMine(m) && m.readAt === null)) return;

    this.chat.markRead(id, last).subscribe({
      next: () => {
        this.conversations.update(list =>
          list.map(c => c.connectionId === id ? { ...c, unreadCount: 0 } : c));
        this.chat.refreshUnread().subscribe({ error: () => undefined });
      },
      error: () => undefined
    });
  }

  private merge(incoming: readonly ProviderChatMessage[]): void {
    if (incoming.length === 0) return;
    const byId = new Map(this.messages().map(m => [m.messageId, m]));
    for (const message of incoming) byId.set(message.messageId, message);
    this.messages.set([...byId.values()].sort((a, b) => a.sequence - b.sequence));
  }

  private lastSequence(): number {
    const list = this.messages();
    return list.length ? list[list.length - 1].sequence : 0;
  }

  private scrollToEnd(): void {
    setTimeout(() => {
      const element = this.thread()?.nativeElement;
      if (element) element.scrollTop = element.scrollHeight;
    });
  }

  private describe(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 403) return 'This traveler is not accepting messages from you right now.';
      if (error.status === 413) return 'That file is too large.';
      if (error.status === 415) return 'That file type is not allowed.';
      if (error.status === 429) return 'Too many uploads. Please wait a little and try again.';
      const title = (error.error as { title?: unknown } | null)?.title;
      if (typeof title === 'string' && title && error.status === 400) return title;
    }
    return fallback;
  }
}
