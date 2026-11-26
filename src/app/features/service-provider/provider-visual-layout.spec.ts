import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import {
  beforeEach,
  describe,
  expect,
  it
} from 'vitest';

import { API_CONFIG } from '../../core/config/api.config';

import { BusinessProfile } from './pages/business-profile/business-profile';

import { MyListings } from './pages/my-listings/my-listings';

import { ListingDetails } from './pages/listing-details/listing-details';

describe('Provider final visual layout', () => {

  beforeEach(() => {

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

  it('provides a real verification navigation link on the business profile', () => {

    const fixture =
      TestBed.createComponent(BusinessProfile);

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    const link = root.querySelector(
      '.verification-panel #open-business-verification'
    );

    expect(link?.getAttribute('href'))
      .toBe('/service-provider/verification');

    expect(link?.textContent)
      .toContain('Open verification');

  });

  it('avoids duplicate verification navigation in setup mode', () => {

    const fixture =
      TestBed.createComponent(BusinessProfile);

    fixture.componentRef.setInput('setupMode', true);

    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector(
        '#open-business-verification'
      )
    ).toBeNull();

  });

  it('retains creation requirements navigation without unavailable filters', () => {

    const fixture = TestBed.createComponent(MyListings);

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(
      root.querySelector('.listing-toolbar .listing-action')
        ?.getAttribute('href')
    ).toBe('/service-provider/my-listings/create');

    expect(root.querySelector('.filters'))
      .toBeNull();

    expect(root.querySelectorAll('.listing-row').length)
      .toBe(0);

  });

  it('places available filters and creation navigation in the same toolbar', () => {

    const fixture = TestBed.createComponent(MyListings);

    fixture.componentRef.setInput('listings', []);

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('.listing-toolbar .filters'))
      .not.toBeNull();

    expect(root.querySelector('.listing-toolbar .listing-navigation'))
      .not.toBeNull();

    expect(root.querySelectorAll('.listing-navigation').length)
      .toBe(1);

  });

  it('renders a dedicated unavailable card without listing management actions', () => {

    const fixture =
      TestBed.createComponent(ListingDetails);

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    const state = root.querySelector(
      '.unavailable-panel [role="status"]'
    );

    expect(state?.textContent)
      .toContain('Listing unavailable');

    expect(root.querySelector('.details-grid'))
      .toBeNull();

    expect(root.querySelector('.manage-link'))
      .toBeNull();

    expect(root.querySelector('.back-link')?.getAttribute('href'))
      .toBe('/service-provider/my-listings');

    expect(fixture.componentInstance.canEdit())
      .toBe(false);

  });

});