import { API_CONFIG } from '../../../../core/config/api.config';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, it, expect, beforeEach } from 'vitest';
import { AccountSettings } from './account-settings';

describe('AccountSettings', () => {

  const account = {
    userId: 'test-user',
    fullName: 'Test account',
    email: 'provider@example.com',
    phoneNumber: null,
    isEmailVerified: true
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AccountSettings],
      providers: [
        provideRouter([]),
        {
          provide: API_CONFIG,
          useValue: { baseUrl: null }
        }
      ]
    }).compileComponents();
  });

  it('renders all settings sections', () => {
    const fixture = TestBed.createComponent(AccountSettings);
    fixture.detectChanges();

    const content = fixture.nativeElement.textContent;

    expect(content).toContain('Shared account');
    expect(content).toContain('Notification preferences');
    expect(content).toContain('Account actions');
    expect(content).toContain('Session security');
  });

  it('does not fabricate account information', () => {
    const fixture = TestBed.createComponent(AccountSettings);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector(
      '#account-email'
    ).value).toBe('Unavailable');
  });

  it('renders supplied identity as read only', () => {
    const fixture = TestBed.createComponent(AccountSettings);
    fixture.componentRef.setInput('account', account);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(
      Array.from(root.querySelectorAll('input'))
        .every(field => field.readOnly)
    ).toBe(true);

    expect(fixture.componentInstance.emailVerificationLabel)
      .toBe('Verified');
  });

  it('recognizes unverified accounts', () => {
    const fixture = TestBed.createComponent(AccountSettings);

    fixture.componentRef.setInput('account', {
      ...account,
      isEmailVerified: false
    });

    fixture.detectChanges();

    expect(fixture.componentInstance.emailVerificationLabel)
      .toBe('Not verified');
  });

  it('offers sign out and keeps navigation', () => {
    const fixture = TestBed.createComponent(AccountSettings);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect([...root.querySelectorAll('button')].map(b => b.textContent?.trim())).toEqual(['Sign out']);
    expect(root.querySelector('.action-link')).not.toBeNull();
    expect(root.querySelector('.back-link')).not.toBeNull();
  });

});
