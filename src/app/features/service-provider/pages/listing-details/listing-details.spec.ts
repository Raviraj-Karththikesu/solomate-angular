import { API_CONFIG } from '../../../../core/config/api.config';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  describe,
  it,
  expect,
  beforeEach
} from 'vitest';

import { ListingDetails } from './listing-details';

describe('ListingDetails', () => {

  const listing = {
    listingId: 'test-listing',
    providerId: 'test-provider',
    categoryId: 'test-category',
    title: 'Test listing',
    listingType: 'Test experience',
    description: 'Test description',
    locationLabel: 'Test location',
    priceMin: 100,
    priceMax: 200,
    currencyCode: 'LKR',
    status: 'Draft',
    version: 'AAAAAAAAAAA=',
    reviewFeedback: null,
    updatedAt: '2026-11-01T10:00:00Z'
  };

  const profile = {
    providerId: 'test-provider',
    businessName: 'Test business',
    description: null,
    status: 'Approved',
    version: 'AAAAAAAAAAA=',
    allowedEditFields: [],
    reviewFeedback: null
  };

  const categories = [{
    categoryId: 'test-category',
    name: 'Test category',
    isActive: true
  }];

  beforeEach(async () => {

    await TestBed.configureTestingModule({
      imports: [ListingDetails],
      providers: [
        provideRouter([]),
        {
          provide: API_CONFIG,
          useValue: { baseUrl: null }
        }
      ]
    }).compileComponents();

  });

  function loadedFixture() {

    const fixture =
      TestBed.createComponent(ListingDetails);

    fixture.componentRef.setInput('listing', listing);
    fixture.componentRef.setInput('profile', profile);
    fixture.componentRef.setInput('categories', categories);

    fixture.detectChanges();

    return fixture;
  }

  it('renders an unavailable state without real data', () => {

    const fixture =
      TestBed.createComponent(ListingDetails);

    fixture.detectChanges();

    expect(fixture.nativeElement.textContent)
      .toContain('Listing unavailable');

    expect(fixture.componentInstance.canEdit())
      .toBe(false);

  });

  it('renders supplied owned listing details', () => {

    const fixture = loadedFixture();

    expect(fixture.nativeElement.textContent)
      .toContain('Test listing');

    expect(fixture.nativeElement.textContent)
      .toContain('Test category');

    expect(fixture.nativeElement.textContent)
      .toContain('Test description');

    expect(fixture.componentInstance.canEdit())
      .toBe(true);

  });

  it('does not display another provider listing', () => {

    const fixture = loadedFixture();

    fixture.componentRef.setInput('profile', {
      ...profile,
      providerId: 'different-provider'
    });

    fixture.detectChanges();

    expect(fixture.componentInstance.ownedListing())
      .toBeNull();

    expect(fixture.nativeElement.textContent)
      .not.toContain('Test description');

  });

  it('hides edit navigation for non-draft records', () => {

    const fixture = loadedFixture();

    fixture.componentRef.setInput('listing', {
      ...listing,
      status: 'Published'
    });

    fixture.detectChanges();

    expect(fixture.componentInstance.canEdit())
      .toBe(false);

    expect(fixture.nativeElement.querySelector(
      'a.manage-link'
    )).toBeNull();

  });

  it('renders administrator review feedback', () => {

    const fixture = loadedFixture();

    fixture.componentRef.setInput('listing', {
      ...listing,
      status: 'ChangesRequested',
      reviewFeedback: 'Test correction requested'
    });

    fixture.detectChanges();

    expect(fixture.nativeElement.textContent)
      .toContain('Test correction requested');

  });

  it('preserves unavailable mutation restrictions', () => {

    const fixture = loadedFixture();

    expect(fixture.nativeElement.querySelector(
      'button[type="submit"]'
    )).toBeNull();

    expect(fixture.nativeElement.querySelector(
      '.back-link'
    )).not.toBeNull();

  });

});
