import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';

import { API_CONFIG, buildApiUrl } from '../../../core/config/api.config';

/** One traveler conversation in the business inbox. */
export interface ProviderChatConversation {
  readonly connectionId: string;
  readonly travelerId: string;
  readonly travelerName: string;
  readonly travelerPhotoUrl: string | null;
  readonly lastMessage: string | null;
  readonly lastMessageAt: string | null;
  readonly unreadCount: number;
  readonly isBlocked: boolean;
  /** The provider's service the traveler first asked about, when known. */
  readonly serviceTitle: string | null;
}

export interface ProviderChatInbox {
  readonly conversations: readonly ProviderChatConversation[];
  readonly nextCursor: string | null;
  readonly hasMore: boolean;
}

export interface ProviderChatAttachment {
  readonly attachmentId: string;
  readonly originalName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly status?: string;
}

export interface ProviderChatLocation {
  readonly latitude: number;
  readonly longitude: number;
  readonly label?: string | null;
}

/** A chat message, as the Connect Me chat returns it. */
export interface ProviderChatMessage {
  readonly messageId: string;
  readonly connectionId: string;
  readonly senderId: string;
  readonly clientMessageId: string;
  readonly sequence: number;
  readonly kind: string;
  readonly text: string | null;
  readonly attachments: readonly ProviderChatAttachment[];
  readonly location: ProviderChatLocation | null;
  readonly sentAt: string;
  readonly deliveredAt: string | null;
  readonly readAt: string | null;
  readonly isDeleted: boolean;
}

export interface ProviderChatHistory {
  readonly messages: readonly ProviderChatMessage[];
  readonly nextCursor: string | null;
  readonly hasMore: boolean;
}

export interface ProviderChatUnread {
  readonly messages: number;
  readonly conversations: number;
}

export type ProviderChatSendKind = 'Text' | 'Image' | 'Pdf' | 'Location';

export interface ProviderChatSend {
  readonly kind: ProviderChatSendKind;
  readonly text?: string | null;
  readonly attachmentIds?: readonly string[];
  readonly location?: ProviderChatLocation;
}

/** Image and PDF limits shown to the provider before uploading (the server checks again). */
export const CHAT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const CHAT_PDF_TYPE = 'application/pdf';
export const CHAT_MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const CHAT_MAX_PDF_BYTES = 10 * 1024 * 1024;

/**
 * Chat between the provider's business and travelers who contacted it from Local Lens.
 * The server only ever returns this business's own conversations.
 */
@Injectable({ providedIn: 'root' })
export class ProviderChatService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);

  /** Unread traveler messages, shared by the navigation badge and the bell. */
  readonly unread = signal<ProviderChatUnread>({ messages: 0, conversations: 0 });

  conversations(cursor?: string | null): Observable<ProviderChatInbox> {
    let params = new HttpParams().set('limit', 30);
    if (cursor) params = params.set('cursor', cursor);
    return this.http.get<ProviderChatInbox>(this.url('conversations'), { params });
  }

  refreshUnread(): Observable<ProviderChatUnread> {
    return this.http.get<ProviderChatUnread>(this.url('unread-count')).pipe(
      tap(value => this.unread.set(value))
    );
  }

  messages(connectionId: string, cursor?: string | null): Observable<ProviderChatHistory> {
    let params = new HttpParams().set('limit', 50);
    if (cursor) params = params.set('cursor', cursor);
    return this.http.get<ProviderChatHistory>(this.url('conversations', connectionId, 'messages'), { params });
  }

  /** Only messages newer than the given sequence (used for the 10-second refresh). */
  messagesAfter(connectionId: string, afterSequence: number): Observable<ProviderChatHistory> {
    const params = new HttpParams().set('limit', 50).set('afterSequence', afterSequence);
    return this.http.get<ProviderChatHistory>(this.url('conversations', connectionId, 'messages'), { params });
  }

  send(connectionId: string, message: ProviderChatSend): Observable<ProviderChatMessage> {
    return this.http.post<ProviderChatMessage>(this.url('conversations', connectionId, 'messages'), {
      clientMessageId: crypto.randomUUID(),
      kind: message.kind,
      text: message.text ?? null,
      attachmentIds: message.attachmentIds ?? [],
      location: message.location ?? null
    });
  }

  markRead(connectionId: string, throughSequence: number): Observable<void> {
    return this.http.post<void>(this.url('conversations', connectionId, 'read'), { throughSequence });
  }

  upload(connectionId: string, kind: 'Image' | 'Pdf', file: File): Observable<ProviderChatAttachment> {
    const form = new FormData();
    form.append('connectionId', connectionId);
    form.append('kind', kind);
    form.append('file', file, file.name);
    return this.http.post<ProviderChatAttachment>(this.url('attachments'), form);
  }

  /** Attachments need the signed-in session, so they are read as blobs. */
  attachment(attachmentId: string): Observable<Blob> {
    return this.http.get(this.url('attachments', attachmentId), { responseType: 'blob' });
  }

  private url(...segments: string[]): string {
    return buildApiUrl(this.config, 'v1', 'provider', 'chat', ...segments);
  }
}

/** Ready-made "ask for details" questions the provider can send with one click. */
export interface DetailRequestOption {
  readonly id: string;
  readonly label: string;
  readonly text: string;
}

export const DETAIL_REQUEST_OPTIONS: readonly DetailRequestOption[] = [
  { id: 'date', label: 'Travel date', text: 'Which date (and time) would you like to book?' },
  { id: 'people', label: 'Number of people', text: 'How many people will be joining?' },
  {
    id: 'pickup',
    label: 'Pickup location',
    text: 'Where should we pick you up? Please share your location using the 📍 button in the chat.'
  },
  { id: 'photo', label: 'Photo', text: 'Could you please send a photo? Use the 📷 button in the chat.' },
  {
    id: 'document',
    label: 'Document (PDF)',
    text: 'Could you please send the document as a PDF? Use the 📎 button in the chat.'
  },
  { id: 'phone', label: 'Contact number', text: 'Could you share a contact number so we can reach you on the day?' },
  { id: 'budget', label: 'Budget', text: 'Do you have a budget in mind for this?' },
  { id: 'needs', label: 'Special requests', text: 'Do you have any special requests (language, food, accessibility)?' }
];

/**
 * Reads coordinates from "lat, lng" or a Google Maps link (…@7.29,80.63… or ?q=7.29,80.63).
 * Returns null when nothing valid is found.
 */
export function parseCoordinates(input: string): { latitude: number; longitude: number } | null {
  const value = input.trim();
  if (!value) return null;

  const patterns = [
    /@(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)/,
    /[?&](?:q|query|ll|destination)=(-?\d{1,2}(?:\.\d+)?)(?:,|%2C)\s*(-?\d{1,3}(?:\.\d+)?)/i,
    /^(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)$/
  ];

  for (const pattern of patterns) {
    const match = pattern.exec(value);
    if (!match) continue;
    const latitude = Number(match[1]);
    const longitude = Number(match[2]);
    if (
      Number.isFinite(latitude) && Number.isFinite(longitude) &&
      Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 &&
      !(latitude === 0 && longitude === 0)
    ) {
      return { latitude, longitude };
    }
  }

  return null;
}

export function mapsLink(location: ProviderChatLocation): string {
  return `https://www.google.com/maps/search/?api=1&query=${location.latitude},${location.longitude}`;
}
