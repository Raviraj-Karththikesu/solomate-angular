import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import { AdminAnnouncements } from './admin-announcements';
import { AdminAnnouncementsService, type AdminAnnouncement } from './admin-announcements.service';

describe('Admin announcements', () => {
  const sent: AdminAnnouncement = {
    announcementId: '00000000-0000-4000-8000-000000000001',
    message: 'Heavy rain in Ella this weekend. Plan indoor visits.',
    sentBy: null,
    sentAt: '2026-12-10T08:00:00Z',
    recipients: 8,
    read: 3
  };
  const list = vi.fn();
  const send = vi.fn();

  beforeEach(() => {
    list.mockReset();
    send.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: AdminAnnouncementsService, useValue: { list, send } }]
    });
  });

  async function open(items: AdminAnnouncement[]) {
    list.mockReturnValue(of(items));
    const fixture = TestBed.createComponent(AdminAnnouncements);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  async function type(fixture: Awaited<ReturnType<typeof open>>, text: string) {
    const area = fixture.nativeElement.querySelector('#announcement-message') as HTMLTextAreaElement;
    area.value = text;
    area.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('lists sent announcements with reach', async () => {
    const fixture = await open([sent]);
    const text = fixture.nativeElement.textContent as string;

    expect(text).toContain('Heavy rain in Ella');
    expect(text).toContain('8 travelers');
    expect(text).toContain('3 read');
  });

  it('shows an empty state', async () => {
    const fixture = await open([]);

    expect(fixture.nativeElement.querySelector('#announcements-empty')).not.toBeNull();
  });

  it('cannot send an empty message', async () => {
    const fixture = await open([]);
    await type(fixture, '   ');
    const button = fixture.nativeElement.querySelector('#announcement-review') as HTMLButtonElement;

    expect(button.disabled).toBe(true);
  });

  it('asks for confirmation, then sends the trimmed text once', async () => {
    const fixture = await open([]);
    send.mockReturnValue(of({ ...sent, message: 'Hello travelers' }));
    await type(fixture, '  Hello travelers  ');
    (fixture.nativeElement.querySelector('#announcement-review') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(send).not.toHaveBeenCalled();

    (fixture.nativeElement.querySelector('#announcement-send') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith('Hello travelers');
    expect(fixture.nativeElement.textContent).toContain('Sent to 8 travelers.');
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('explains a duplicate', async () => {
    const fixture = await open([]);
    send.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    await type(fixture, 'Hello');
    (fixture.nativeElement.querySelector('#announcement-review') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('#announcement-send') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('already sent in the last 10 minutes');
  });
});
