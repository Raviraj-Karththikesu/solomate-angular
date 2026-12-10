import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_CONFIG } from '../../../../core/config/api.config';
import { DETAIL_REQUEST_OPTIONS, mapsLink, parseCoordinates } from '../../services/provider-chat.service';
import { ProviderMessages } from './messages';

const API = 'https://api.example.test/api';
const CHAT = `${API}/v1/provider/chat`;
const CONNECTION = '30ccdee1-fc6c-48c6-8201-5eea6e2b83ca';
const TRAVELER = 'bb7ad5f3-757e-437c-b5b0-de25ced02b34';
const BUSINESS = '1a013db5-8f64-4c33-821e-32f8bdd3c86b';

const conversation = {
  connectionId: CONNECTION,
  travelerId: TRAVELER,
  travelerName: 'Team Traveler',
  travelerPhotoUrl: null,
  lastMessage: 'Hi!',
  lastMessageAt: '2026-12-10T15:00:00Z',
  unreadCount: 1,
  isBlocked: false,
  serviceTitle: 'Kandy Tuk Tuk Tour'
};

function message(sequence: number, senderId: string, kind: string, extra: Record<string, unknown> = {}) {
  return {
    messageId: `m${sequence}`, connectionId: CONNECTION, senderId, clientMessageId: `c${sequence}`,
    sequence, kind, text: null, attachments: [], location: null, sentAt: '2026-12-10T15:00:00Z',
    deliveredAt: null, readAt: null, isDeleted: false, ...extra
  };
}

describe('parseCoordinates', () => {
  it('reads plain coordinates and Google Maps links', () => {
    expect(parseCoordinates('7.2936, 80.6413')).toEqual({ latitude: 7.2936, longitude: 80.6413 });
    expect(parseCoordinates('https://www.google.com/maps/@7.2936,80.6413,15z')).toEqual({ latitude: 7.2936, longitude: 80.6413 });
    expect(parseCoordinates('https://maps.google.com/?q=6.9271,79.8612')).toEqual({ latitude: 6.9271, longitude: 79.8612 });
  });

  it('rejects text, out-of-range and zero points', () => {
    expect(parseCoordinates('Kandy lake')).toBeNull();
    expect(parseCoordinates('95, 80')).toBeNull();
    expect(parseCoordinates('0, 0')).toBeNull();
    expect(parseCoordinates('')).toBeNull();
  });

  it('builds a Google Maps search link', () => {
    expect(mapsLink({ latitude: 7.29, longitude: 80.63 })).toBe('https://www.google.com/maps/search/?api=1&query=7.29,80.63');
  });
});

describe('ProviderMessages', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProviderMessages],
      providers: [
        provideRouter([{ path: 'service-provider/messages/:connectionId', component: ProviderMessages }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_CONFIG, useValue: { baseUrl: API } }
      ]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.match(() => true);
    TestBed.resetTestingModule();
  });

  it('shows an empty state when nobody has written yet', () => {
    const fixture = TestBed.createComponent(ProviderMessages);
    fixture.detectChanges();
    http.expectOne(`${CHAT}/conversations?limit=30`).flush({ conversations: [], nextCursor: null, hasMore: false });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No messages yet');
  });

  it('lists conversations with the service they are about and unread counts', () => {
    const fixture = TestBed.createComponent(ProviderMessages);
    fixture.detectChanges();
    http.expectOne(`${CHAT}/conversations?limit=30`).flush({ conversations: [conversation], nextCursor: null, hasMore: false });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Team Traveler');
    expect(root.textContent).toContain('About: Kandy Tuk Tuk Tour');
    expect(root.querySelector('.unread')?.textContent?.trim()).toBe('1');
  });

  it('opens a conversation, marks it read, and sends a ready-made question', async () => {
    const fixture = TestBed.createComponent(ProviderMessages);
    const component = fixture.componentInstance as unknown as {
      open(id: string): void;
      ask(option: (typeof DETAIL_REQUEST_OPTIONS)[number]): void;
    };
    fixture.detectChanges();
    http.expectOne(`${CHAT}/conversations?limit=30`).flush({ conversations: [conversation], nextCursor: null, hasMore: false });

    component.open(CONNECTION);
    http.expectOne(`${CHAT}/conversations/${CONNECTION}/messages?limit=50`).flush({
      messages: [
        message(2, BUSINESS, 'Location', { location: { latitude: 7.29, longitude: 80.63, label: 'Pickup' } }),
        message(1, TRAVELER, 'Text', { text: 'Hi! I would like to book.' })
      ],
      nextCursor: null,
      hasMore: false
    });
    fixture.detectChanges();

    const read = http.expectOne(`${CHAT}/conversations/${CONNECTION}/read`);
    expect(read.request.body).toEqual({ throughSequence: 2 });
    read.flush(null);

    const root = fixture.nativeElement as HTMLElement;
    const bubbles = [...root.querySelectorAll('.bubble-row')];
    expect(bubbles[0].classList.contains('mine')).toBe(false);
    expect(bubbles[1].classList.contains('mine')).toBe(true);
    expect(root.querySelector('a.location')?.getAttribute('href')).toContain('query=7.29,80.63');

    const people = DETAIL_REQUEST_OPTIONS.find(o => o.id === 'people')!;
    component.ask(people);
    const send = http.expectOne(`${CHAT}/conversations/${CONNECTION}/messages`);
    expect(send.request.method).toBe('POST');
    expect(send.request.body).toMatchObject({ kind: 'Text', text: people.text, attachmentIds: [] });
    expect(typeof send.request.body.clientMessageId).toBe('string');
  });

  it('explains a refusal from a traveler who is not accepting messages', () => {
    const fixture = TestBed.createComponent(ProviderMessages);
    const component = fixture.componentInstance as unknown as { open(id: string): void; sendText(): void; draft: { set(v: string): void } };
    fixture.detectChanges();
    http.expectOne(`${CHAT}/conversations?limit=30`).flush({ conversations: [conversation], nextCursor: null, hasMore: false });
    component.open(CONNECTION);
    http.expectOne(`${CHAT}/conversations/${CONNECTION}/messages?limit=50`).flush({ messages: [], nextCursor: null, hasMore: false });

    component.draft.set('Hello');
    component.sendText();
    http.expectOne(`${CHAT}/conversations/${CONNECTION}/messages`).flush({}, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('not accepting messages');
  });
});
