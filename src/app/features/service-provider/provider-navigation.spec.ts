import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { providerRoutes } from './provider.routes';
import { MyListings } from './pages/my-listings/my-listings';

describe('Provider navigation', () => {

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'service-provider',
            children: providerRoutes
          }
        ])
      ]
    });
  });

  it('navigates to business setup', async () => {
    const harness = await RouterTestingHarness.create(
      '/service-provider/business-profile/setup'
    );

    expect(harness.routeNativeElement?.textContent)
      .toContain('Business Setup');
  });

  it('navigates to verification requirements', async () => {
    const harness = await RouterTestingHarness.create(
      '/service-provider/verification'
    );

    expect(harness.routeNativeElement?.textContent)
      .toContain('Business Verification');
  });

  it('navigates to listing creation without granting eligibility', async () => {
    const harness = await RouterTestingHarness.create(
      '/service-provider/my-listings/create'
    );

    expect(harness.routeNativeElement?.textContent)
      .toContain('Business eligibility unavailable');
  });

  it('navigates to listing details without inventing records', async () => {
    const harness = await RouterTestingHarness.create(
      '/service-provider/my-listings/test-record'
    );

    expect(harness.routeNativeElement?.textContent)
      .toContain('Listing unavailable');
  });

  it('renders details navigation for supplied listing records', () => {
    const fixture = TestBed.createComponent(MyListings);

    fixture.componentRef.setInput('listings', [{
      listingId: 'test-record',
      categoryId: 'test-category',
      title: 'Test listing',
      status: 'Draft',
      updatedAt: '2026-11-01T10:00:00Z'
    }]);

    fixture.detectChanges();

    const row = fixture.nativeElement.querySelector(
      '.listing-row'
    );

    expect(row?.querySelector('a')?.getAttribute('href'))
      .toBe('/service-provider/my-listings/test-record');
  });

});
