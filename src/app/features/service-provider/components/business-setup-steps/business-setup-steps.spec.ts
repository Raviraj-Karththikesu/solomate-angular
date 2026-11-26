import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { API_CONFIG } from '../../../../core/config/api.config';

import { BusinessSetupSteps } from './business-setup-steps';

import { BusinessProfile } from '../../pages/business-profile/business-profile';

describe('BusinessSetupSteps', () => {

  it('preserves the three ordered setup stages and current step', () => {

    const fixture = TestBed.createComponent(
      BusinessSetupSteps
    );

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    const list = root.querySelector(
      'ol[aria-label="Business setup stages"]'
    );

    expect(list).not.toBeNull();

    const items = Array.from(
      list?.querySelectorAll('li') ?? []
    );

    expect(items.length).toBe(3);

    expect(
      items.map(item =>
        item.querySelector('.step-number')?.textContent?.trim()
      )
    ).toEqual(['1', '2', '3']);

    expect(
      items.map(item =>
        item.querySelector('span:last-child')?.textContent?.trim()
      )
    ).toEqual([
      'Business details',
      'Evidence',
      'Submit'
    ]);

    expect(
      list?.querySelectorAll('[aria-current="step"]').length
    ).toBe(1);

    expect(items[0].getAttribute('aria-current'))
      .toBe('step');

    expect(root.querySelectorAll('button').length)
      .toBe(0);

  });

  it('renders setup stages only in business setup mode', () => {

    TestBed.configureTestingModule({

      imports: [BusinessProfile],

      providers: [
        provideRouter([]),
        {
          provide: API_CONFIG,
          useValue: { baseUrl: null }
        }
      ]

    });

    const fixture = TestBed.createComponent(
      BusinessProfile
    );

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(
      root.querySelector('app-business-setup-steps')
    ).toBeNull();

    fixture.componentRef.setInput('setupMode', true);

    fixture.detectChanges();

    expect(
      root.querySelectorAll(
        'app-business-setup-steps ol.setup-steps li'
      ).length
    ).toBe(3);

    fixture.componentRef.setInput('setupMode', false);

    fixture.detectChanges();

    expect(
      root.querySelector('app-business-setup-steps')
    ).toBeNull();

  });

});