import { API_CONFIG } from '../../../../core/config/api.config';
import { provideRouter } from '@angular/router';
import { beforeEach as configureTestRouter } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect } from 'vitest';
import { BusinessProfile } from './business-profile';

describe('BusinessProfile', () => {

  configureTestRouter(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: API_CONFIG,
          useValue: { baseUrl: null }
        }
      ]
    });
  });


  it('renders the approved profile layout', () => {
    const fixture = TestBed.createComponent(BusinessProfile);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).toContain('Business information');
    expect(root.textContent).toContain('Business identity');
    expect(root.textContent).toContain('Verification');
  });

  it('does not fabricate business information', () => {
    const fixture = TestBed.createComponent(BusinessProfile);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector(
      '#business-name'
    ) as HTMLInputElement;

    expect(input.value).toBe('');
    expect(input.readOnly).toBe(true);
  });

  it('renders supplied profile information', () => {
    const fixture = TestBed.createComponent(BusinessProfile);

    fixture.componentRef.setInput('profile', {
      providerId: 'test-provider',
      businessName: 'Test business',
      description: 'Test description',
      status: 'Draft',
      version: 'AAAAAAAAAAA=',
      allowedEditFields: ['businessName'],
      reviewFeedback: null
    });

    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector(
      '#business-name'
    ) as HTMLInputElement;

    expect(input.value).toBe('Test business');
    expect(fixture.nativeElement.textContent)
      .toContain('Draft');
  });

  it('keeps unavailable mutations inactive', () => {
    const fixture = TestBed.createComponent(BusinessProfile);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector(
        'button[type="submit"]'
      )
    ).toBeNull();
  });

});
