import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, it, expect, beforeEach } from 'vitest';
import { BusinessSetup } from './business-setup';

describe('BusinessSetup', () => {

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BusinessSetup],
      providers: [provideRouter([])]
    }).compileComponents();
  });

  it('renders the business setup heading', () => {
    const fixture = TestBed.createComponent(BusinessSetup);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('h1')
        .textContent.trim()
    ).toBe('Business Setup');
  });

  it('renders all three setup stages', () => {
    const fixture = TestBed.createComponent(BusinessSetup);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('.setup-steps li').length)
      .toBe(3);

    expect(
      root.querySelector('[aria-current="step"]')
        ?.textContent
    ).toContain('Business details');
  });

  it('preserves unavailable mutation restrictions', () => {
    const fixture = TestBed.createComponent(BusinessSetup);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('input')?.readOnly)
      .toBe(true);

    expect(root.querySelector('button[type="submit"]'))
      .toBeNull();

    expect(root.querySelector('.cancel-link'))
      .not.toBeNull();
  });

});
