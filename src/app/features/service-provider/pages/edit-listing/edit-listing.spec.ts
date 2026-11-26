import { API_CONFIG } from '../../../../core/config/api.config';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, it, expect, beforeEach } from 'vitest';
import { EditListing } from './edit-listing';

describe('EditListing', () => {

  const listing = {
    listingId: 'test-listing',
    providerId: 'test-provider',
    categoryId: 'test-category',
    listingType: 'Test type',
    title: 'Test listing',
    description: 'Test description',
    locationLabel: 'Test location',
    priceMin: 100,
    priceMax: 200,
    currencyCode: 'LKR',
    status: 'Draft',
    version: 'AAAAAAAAAAA='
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
      imports: [EditListing],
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

    const fixture = TestBed.createComponent(EditListing);

    fixture.componentRef.setInput('listing', listing);
    fixture.componentRef.setInput('profile', profile);
    fixture.componentRef.setInput('categories', categories);

    fixture.detectChanges();

    return fixture;
  }

  it('renders the unavailable state without fake data', () => {

    const fixture = TestBed.createComponent(EditListing);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).toContain('Edit Listing');
    expect(root.textContent).toContain('Listing checklist');
    expect(root.textContent).toContain('Version control');

    expect(fixture.componentInstance.form.disabled)
      .toBe(true);

  });

  it('allows local editing for eligible owned drafts', () => {

    const fixture = loadedFixture();
    const component = fixture.componentInstance;

    expect(component.canEdit).toBe(true);
    expect(component.form.enabled).toBe(true);

    expect(component.form.controls.title.value)
      .toBe('Test listing');

    const typeInput = fixture.nativeElement.querySelector(
      '#listing-type'
    ) as HTMLInputElement;

    expect(typeInput.readOnly).toBe(true);

  });

  it('blocks editing for non-draft listings', () => {

    const fixture = loadedFixture();

    fixture.componentRef.setInput('listing', {
      ...listing,
      status: 'Published'
    });

    fixture.detectChanges();

    expect(fixture.componentInstance.canEdit)
      .toBe(false);

    expect(fixture.componentInstance.form.disabled)
      .toBe(true);

  });

  it('blocks editing when the supplied owner does not match', () => {

    const fixture = loadedFixture();

    fixture.componentRef.setInput('profile', {
      ...profile,
      providerId: 'different-provider'
    });

    fixture.detectChanges();

    expect(fixture.componentInstance.canEdit)
      .toBe(false);

  });

  it('validates price range and supports local reset', () => {

    const fixture = loadedFixture();
    const component = fixture.componentInstance;

    component.form.controls.priceMin.setValue(500);

    expect(component.priceRangeInvalid).toBe(true);

    component.resetDraft();

    expect(component.priceRangeInvalid).toBe(false);

    expect(component.form.controls.priceMin.value)
      .toBe(100);

  });

  it('does not activate save or submission', () => {

    const fixture = loadedFixture();

    expect(fixture.nativeElement.querySelector(
      'button[type="submit"]'
    )).toBeNull();

  });

});
