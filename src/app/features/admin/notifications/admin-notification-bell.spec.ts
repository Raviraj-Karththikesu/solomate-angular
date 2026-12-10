import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { ROLES } from '../../../core/models/auth.models';
import { AdminNotificationBell } from './admin-notification-bell';
import { AdminNotificationsService, type AdminNotification } from './admin-notifications.service';

describe('Admin notification bell', () => {
  const admin = '00000000-0000-4000-8000-0000000000ad';
  const list = vi.fn();
  const ago = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
  const item = (over: Partial<AdminNotification> = {}): AdminNotification => ({
    key: 'report:1', kind: 'report', title: 'New report: Harassment', detail: 'From chat',
    occurredAt: ago(2), link: '/admin/reports/1', urgent: false, ...over
  });

  function setup(signedIn: boolean) {
    localStorage.clear();
    list.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AdminNotificationsService, useValue: { list } },
        {
          provide: AuthService,
          useValue: {
            currentState: () => signedIn
              ? { status: 'authenticated', user: { userId: admin, role: ROLES.administrator } }
              : { status: 'anonymous' }
          }
        }
      ]
    });
  }

  function open(items: AdminNotification[]) {
    list.mockReturnValue(of(items));
    const fixture = TestBed.createComponent(AdminNotificationBell);
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('stays hidden and asks nothing without an administrator session', () => {
    setup(false);
    const el: HTMLElement = open([]).nativeElement;

    expect(el.querySelector('#admin-bell')).toBeNull();
    expect(list).not.toHaveBeenCalled();
  });

  it('counts unseen items and marks them seen when the list is opened', () => {
    setup(true);
    const fixture = open([item(), item({ key: 'help:1', urgent: true, title: 'Help request: Medical (High)' })]);
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('#admin-bell-count')?.textContent?.trim()).toBe('2');
    expect(el.querySelector('#admin-bell-count')?.classList).toContain('urgent');

    el.querySelector<HTMLButtonElement>('#admin-bell')!.click();
    fixture.detectChanges();

    expect(el.querySelector('#admin-notifications')?.textContent).toContain('Help request: Medical (High)');
    expect(el.querySelectorAll('.item.new')).toHaveLength(2);
    expect(el.querySelector('#admin-bell-count')).toBeNull();
    expect(Number(localStorage.getItem('sm.admin.notifications.seen.' + admin))).toBeGreaterThan(0);
  });

  it('opens the item page when an item is clicked', () => {
    setup(true);
    const fixture = open([item()]);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const el: HTMLElement = fixture.nativeElement;
    el.querySelector<HTMLButtonElement>('#admin-bell')!.click();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('.item')!.click();

    expect(navigate).toHaveBeenCalledWith('/admin/reports/1');
  });

  it('shows a calm empty state', () => {
    setup(true);
    const fixture = open([]);
    const el: HTMLElement = fixture.nativeElement;
    el.querySelector<HTMLButtonElement>('#admin-bell')!.click();
    fixture.detectChanges();

    expect(el.textContent).toContain('Nothing needs your attention');
  });
});
