import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import {
  describe,
  it,
  expect,
  beforeEach
} from 'vitest';

import {
  ProviderNotifications
} from './notifications';

describe('ProviderNotifications', () => {

  beforeEach(async () => {

    await TestBed.configureTestingModule({
      imports: [ProviderNotifications],
      providers: [provideRouter([])]
    }).compileComponents();

  });

  it('renders all notification sections', () => {

    const fixture = TestBed.createComponent(
      ProviderNotifications
    );

    fixture.detectChanges();

    const content = fixture.nativeElement.textContent;

    expect(content).toContain('Your notifications');
    expect(content).toContain('Notification details');
    expect(content).toContain('Privacy');

  });

  it('does not fabricate notification records', () => {

    const fixture = TestBed.createComponent(
      ProviderNotifications
    );

    fixture.detectChanges();

    const content = fixture.nativeElement.textContent;

    expect(content).toContain('Notifications unavailable');
    expect(content).toContain('No notification selected');

  });

  it('does not activate unsupported mutations', () => {

    const fixture = TestBed.createComponent(
      ProviderNotifications
    );

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('button').length)
      .toBe(0);

    expect(root.querySelectorAll('input').length)
      .toBe(0);

  });

  it('provides safe workspace navigation', () => {

    const fixture = TestBed.createComponent(
      ProviderNotifications
    );

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('.back-link').length)
      .toBe(2);

  });

});
