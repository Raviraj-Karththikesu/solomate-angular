import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API_CONFIG } from '../../../../core/config/api.config';
import { ProviderNotifications } from './notifications';

const URL = 'https://localhost:7120/api/v1/provider/notifications';

describe('ProviderNotifications', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProviderNotifications],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_CONFIG, useValue: { baseUrl: 'https://localhost:7120/api' } }
      ]
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function render() {
    const fixture = TestBed.createComponent(ProviderNotifications);
    fixture.detectChanges();
    return fixture;
  }

  it('lists review updates from the server and shows the newest in detail', () => {
    const fixture = render();

    http.expectOne(URL).flush([
      {
        id: 'l-1',
        kind: 'listing',
        targetId: '05968ac4-b655-4dc5-8878-9e7ba97ba6df',
        title: 'Galle Fort lantern night',
        decision: 'Approved',
        message: 'Your listing "Galle Fort lantern night" was approved.',
        createdAt: '2026-12-03T10:00:00Z'
      },
      {
        id: 'p-1',
        kind: 'profile',
        targetId: 'p',
        title: 'Business profile',
        decision: 'ChangesRequested',
        message: 'Your business profile needs changes: add a phone number.',
        createdAt: '2026-12-02T10:00:00Z'
      }
    ]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('.inbox-item').length).toBe(2);
    expect(root.querySelector('.details-placeholder h3')?.textContent).toContain(
      'Galle Fort lantern night'
    );
    expect(root.querySelector('.details-grid a')?.getAttribute('href')).toBe(
      '/service-provider/my-listings/05968ac4-b655-4dc5-8878-9e7ba97ba6df'
    );

    (root.querySelectorAll('.inbox-item')[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelector('.details-placeholder p')?.textContent).toContain(
      'needs changes'
    );
    expect(root.querySelector('.details-grid a')?.getAttribute('href')).toBe(
      '/service-provider/business-profile'
    );
  });

  it('says so when there are no updates instead of inventing any', () => {
    const fixture = render();
    http.expectOne(URL).flush([]);
    fixture.detectChanges();

    const content = (fixture.nativeElement as HTMLElement).textContent;
    expect(content).toContain('No notifications yet');
    expect(content).toContain('No notification selected');
  });

  it('offers a retry when loading fails', () => {
    const fixture = render();
    http.expectOne(URL).flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('could not be loaded');

    (root.querySelector('#notifications-retry') as HTMLButtonElement).click();
    http.expectOne(URL).flush([]);
    fixture.detectChanges();
    expect(root.textContent).toContain('No notifications yet');
  });

  it('provides safe workspace navigation', () => {
    const fixture = render();
    http.expectOne(URL).flush([]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('.back-link').length).toBe(2);
  });
});
