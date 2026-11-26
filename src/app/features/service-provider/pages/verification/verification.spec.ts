import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, it, expect, beforeEach } from 'vitest';
import { ProviderVerification } from './verification';

describe('ProviderVerification', () => {

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProviderVerification],
      providers: [provideRouter([])]
    }).compileComponents();
  });

  it('renders verification sections', () => {
    const fixture = TestBed.createComponent(
      ProviderVerification
    );

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('h1')?.textContent)
      .toContain('Business Verification');

    expect(root.textContent)
      .toContain('Application status');

    expect(root.textContent)
      .toContain('Before submission');
  });

  it('renders three evidence categories and stage two', () => {
    const fixture = TestBed.createComponent(
      ProviderVerification
    );

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('.evidence-row').length)
      .toBe(3);

    expect(root.querySelector('[aria-current="step"]')
      ?.textContent).toContain('Evidence');
  });

  it('does not activate unavailable document operations', () => {
    const fixture = TestBed.createComponent(
      ProviderVerification
    );

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('input[type="file"]'))
      .toBeNull();

    expect(root.querySelector('button[type="submit"]'))
      .toBeNull();

    expect(root.querySelector('.back-link'))
      .not.toBeNull();
  });

});
