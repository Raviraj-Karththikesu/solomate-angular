import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { defer, map } from 'rxjs';
import { API_CONFIG, buildApiUrl } from '../../../core/config/api.config';
import { ROLES } from '../../../core/models/auth.models';
import { AuthService } from '../../../core/services/auth.service';

/** One traveler's "Report and Support" conversation. */
export interface SupportConversation {
  connectionId: string;
  travelerId: string;
  fullName: string;
  lastMessage: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
}

export interface SupportMessage {
  messageId: string;
  senderId: string;
  sequence: number;
  kind: string;
  text: string | null;
  sentAt: string;
  isDeleted: boolean;
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function record(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Unexpected support response.');
  }
  return value as Record<string, unknown>;
}

function text(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

export function parseConversations(value: unknown): SupportConversation[] {
  const items = record(value)['conversations'];
  if (!Array.isArray(items)) throw new Error('Unexpected support response.');
  return items.map(item => {
    const r = record(item);
    const connectionId = text(r['connectionId']) ?? '';
    if (!GUID.test(connectionId)) throw new Error('Unexpected support response.');
    return {
      connectionId,
      travelerId: text(r['travelerId']) ?? '',
      fullName: text(r['fullName']) || 'Traveler',
      lastMessage: text(r['lastMessage']),
      lastMessageAt: text(r['lastMessageAt']),
      unreadCount: typeof r['unreadCount'] === 'number' ? r['unreadCount'] : 0,
    };
  });
}

export function parseMessages(value: unknown): SupportMessage[] {
  const items = record(value)['messages'];
  if (!Array.isArray(items)) throw new Error('Unexpected support response.');
  return items
    .map(item => {
      const r = record(item);
      return {
        messageId: text(r['messageId']) ?? '',
        senderId: text(r['senderId']) ?? '',
        sequence: typeof r['sequence'] === 'number' ? r['sequence'] : 0,
        kind: text(r['kind']) ?? 'Text',
        text: text(r['text']),
        sentAt: text(r['sentAt']) ?? '',
        isDeleted: r['isDeleted'] === true || r['deletedForEveryoneAt'] != null,
      };
    })
    .sort((a, b) => a.sequence - b.sequence);
}

@Injectable({ providedIn: 'root' })
export class AdminSupportService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);
  private readonly auth = inject(AuthService);

  private requireAdmin(): void {
    const state = this.auth.currentState();
    if (state.status !== 'authenticated' || state.user.role !== ROLES.administrator) {
      throw new Error('Administrator session required.');
    }
  }

  private url(...parts: string[]): string {
    return buildApiUrl(this.config, 'v1', 'admin', 'support', ...parts);
  }

  private checkId(connectionId: string): void {
    if (!GUID.test(connectionId)) throw new Error('Invalid conversation identifier.');
  }

  conversations() {
    return defer(() => {
      this.requireAdmin();
      const params = new HttpParams().set('limit', 50);
      return this.http.get<unknown>(this.url('conversations'), { params }).pipe(map(parseConversations));
    });
  }

  messages(connectionId: string) {
    return defer(() => {
      this.requireAdmin();
      this.checkId(connectionId);
      const params = new HttpParams().set('limit', 50);
      return this.http
        .get<unknown>(this.url('conversations', connectionId, 'messages'), { params })
        .pipe(map(parseMessages));
    });
  }

  reply(connectionId: string, message: string) {
    return defer(() => {
      this.requireAdmin();
      this.checkId(connectionId);
      const body = { clientMessageId: crypto.randomUUID(), text: message };
      return this.http.post<unknown>(this.url('conversations', connectionId, 'messages'), body);
    });
  }

  markRead(connectionId: string, throughSequence: number) {
    return defer(() => {
      this.requireAdmin();
      this.checkId(connectionId);
      return this.http.post<void>(this.url('conversations', connectionId, 'read'), { throughSequence });
    });
  }
}
