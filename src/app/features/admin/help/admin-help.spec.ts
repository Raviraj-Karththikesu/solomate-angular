import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { AdminHelp } from './admin-help';
import { AdminHelpService, type AdminHelpRequest } from './admin-help.service';

describe('Admin Help Me monitor', () => {
  const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
  const request = (over: Partial<AdminHelpRequest> = {}): AdminHelpRequest => ({
    requestId: '00000000-0000-4000-8000-000000000001',
    status: 'Searching',
    isActive: true,
    category: 'MEDICAL',
    urgency: 'HIGH',
    details: 'Twisted ankle on the trail.',
    requester: { userId: '00000000-0000-4000-8000-0000000000a1', name: 'Asha' },
    helper: null,
    assignmentStatus: null,
    matchingRound: 2,
    pendingOffers: 3,
    locationLabel: 'Ella',
    latitude: 6.87,
    longitude: 81.04,
    createdAt: minutesAgo(1),
    updatedAt: minutesAgo(1),
    completedAt: null,
    cancelledAt: null,
    ...over
  });

  const list = vi.fn();
  const get = vi.fn();

  beforeEach(() => {
    list.mockReset();
    get.mockReset();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AdminHelpService, useValue: { list, get } }]
    });
  });

  function open(items: AdminHelpRequest[]) {
    list.mockReturnValue(of({ items, totalCount: items.length, page: 1, pageSize: 50 }));
    const fixture = TestBed.createComponent(AdminHelp);
    fixture.detectChanges();
    return fixture;
  }

  it('lists active requests with requester, urgency and waiting helpers', () => {
    const el: HTMLElement = open([request()]).nativeElement;
    const text = el.textContent ?? '';

    expect(list).toHaveBeenCalledWith('active');
    expect(text).toContain('Medical');
    expect(text).toContain('Asha');
    expect(text).toContain('3 offers waiting');
    expect(el.querySelector('.help.late')).toBeNull();
  });

  it('highlights a request with no helper after five minutes', () => {
    const el: HTMLElement = open([request({ createdAt: minutesAgo(7) })]).nativeElement;

    expect(el.querySelector('.help.late')).not.toBeNull();
    expect(el.textContent).toContain('No helper yet');
  });

  it('says so when there are no active requests', () => {
    const el: HTMLElement = open([]).nativeElement;

    expect(el.querySelector('#help-empty')?.textContent).toContain('No active help requests');
  });

  it('opens the detail with timeline and a link to the requester', () => {
    const item = request();
    get.mockReturnValue(of({
      request: item,
      events: [{ occurredAt: minutesAgo(1), action: 'REQUEST_CREATED', status: 'Searching', reason: null }],
      offers: []
    }));
    const fixture = open([item]);
    const el: HTMLElement = fixture.nativeElement;
    el.querySelector<HTMLButtonElement>('.help-main')!.click();
    fixture.detectChanges();

    const detail = el.querySelector('#help-detail')!;
    expect(detail.textContent).toContain('Request created');
    expect(detail.querySelector('a')?.getAttribute('href')).toBe('/admin/users/' + item.requester.userId);
  });
});
