import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { describe, expect, it } from 'vitest';

import { ProviderLayout } from './provider-layout';

describe('Provider listing breadcrumbs', () => {

  const base = '/service-provider/my-listings';

  const id = '11111111-1111-4111-8111-111111111111';

  const cases: [string, string][] = [
    [
      base,
      'My Listings'
    ],
    [
      `${base}/create`,
      'My Listings / Create New Listing'
    ],
    [
      `${base}/${id}`,
      'My Listings / Listing Details'
    ],
    [
      `${base}/${id}/edit`,
      'My Listings / Edit Listing'
    ],
    [
      `${base}/create?source=dashboard`,
      'My Listings / Create New Listing'
    ],
    [
      `${base}/${id}/edit#details`,
      'My Listings / Edit Listing'
    ],
    [
      `${base}/${id}/unknown`,
      'My Listings'
    ]
  ];

  it.each(cases)(
    'returns the safe breadcrumb for %s',
    (url, expected) => {

      TestBed.configureTestingModule({
        providers: [
          {
            provide: Router,
            useValue: { url }
          }
        ]
      });

      const layout = TestBed.runInInjectionContext(
        () => new ProviderLayout()
      );

      expect(layout.listingBreadcrumb).toBe(expected);

      expect(layout.listingBreadcrumb)
        .not.toContain(id);

    }
  );

});