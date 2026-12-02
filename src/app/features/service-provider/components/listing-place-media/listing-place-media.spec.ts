import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';
import { beforeEach, afterEach, describe, expect, it } from 'vitest';

import { API_CONFIG } from '../../../../core/config/api.config';
import { ListingPlaceMedia } from './listing-place-media';

describe('ListingPlaceMedia', () => {
  const base = 'https://localhost:7120/api';
  const listingId = '33333333-3333-4333-8333-333333333333';
  const placeId = '44444444-4444-4444-8444-444444444444';

  const places = [
    { attractionId: placeId, name: 'Kandy Lake', districtName: 'Kandy' },
    {
      attractionId: '55555555-5555-4555-8555-555555555555',
      name: 'Royal Botanic Gardens',
      districtName: 'Kandy'
    }
  ];

  const listing = {
    listingId,
    providerId: '22222222-2222-4222-8222-222222222222',
    categoryId: '66666666-6666-4666-8666-666666666666',
    attractionId: null,
    listingType: 'Service',
    title: 'Lake walk',
    description: 'A walk',
    locationLabel: 'Kandy',
    priceMin: null,
    priceMax: null,
    currencyCode: null,
    status: 'Draft',
    version: 'AAAAAAAAAAE=',
    reviewFeedback: null,
    updatedAt: '2026-12-02T10:00:00Z'
  };

  function http() {
    return TestBed.inject(HttpTestingController);
  }

  function open() {
    const fixture = TestBed.createComponent(ListingPlaceMedia);
    fixture.componentRef.setInput('listing', {
      listingId,
      version: listing.version,
      attractionId: null
    });
    fixture.detectChanges();

    http()
      .expectOne(req => req.url === `${base}/v1/provider/places`)
      .flush(places);
    http()
      .expectOne(`${base}/v1/provider/listings/${listingId}/media`)
      .flush([]);
    fixture.detectChanges();

    return fixture;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_CONFIG, useValue: { baseUrl: base } }
      ]
    });
  });

  afterEach(() => {
    http().verify();
  });

  it('lists catalogue places and saves the chosen one with the listing version', () => {
    const fixture = open();
    const el: HTMLElement = fixture.nativeElement;

    const options = Array.from(
      el.querySelectorAll<HTMLOptionElement>('#place-select option')
    ).map(option => option.textContent?.trim());
    expect(options).toContain('Kandy Lake (Kandy)');

    const select = el.querySelector<HTMLSelectElement>('#place-select')!;
    select.value = placeId;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    let emitted = 0;
    fixture.componentInstance.changed.subscribe(() => emitted++);

    el.querySelector<HTMLButtonElement>('#save-listing-place')!.click();

    const patch = http().expectOne(`${base}/v1/provider/listings/${listingId}`);
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({
      attractionId: placeId,
      expectedVersion: listing.version
    });
    patch.flush({ success: true, data: listing });

    // After a save the listing is read again so the page holds the new version.
    const reread = http().expectOne(
      `${base}/v1/provider/listings/${listingId}`
    );
    expect(reread.request.method).toBe('GET');
    reread.flush({
      success: true,
      data: { ...listing, attractionId: placeId, version: 'AAAAAAAAAAI=' }
    });

    expect(emitted).toBe(1);
  });

  it('previews a chosen image, uploads it once and keeps the file for a retry after a failure', () => {
    const fixture = open();
    const el: HTMLElement = fixture.nativeElement;
    const input = el.querySelector<HTMLInputElement>('#listing-image')!;

    const png = new File([new Uint8Array([137, 80, 78, 71])], 'lake.png', {
      type: 'image/png'
    });
    Object.defineProperty(input, 'files', { value: [png], configurable: true });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    // Preview is shown before anything is sent.
    expect(el.querySelector('figure.preview img')).not.toBeNull();
    http().expectNone(`${base}/v1/provider/listings/${listingId}/media`);

    el.querySelector<HTMLButtonElement>('#upload-listing-image')!.click();
    const first = http().expectOne(
      `${base}/v1/provider/listings/${listingId}/media`
    );
    expect(first.request.method).toBe('POST');
    expect(first.request.body instanceof FormData).toBe(true);
    expect((first.request.body as FormData).get('expectedVersion')).toBe(
      listing.version
    );
    first.flush('unavailable', { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();

    // The failure is explained and the chosen file is still there to retry.
    expect(el.textContent).toContain('Image storage is not available');
    expect(el.querySelector('figure.preview img')).not.toBeNull();
    expect(
      el.querySelector<HTMLButtonElement>('#upload-listing-image')!.textContent
    ).toContain('Retry upload');

    el.querySelector<HTMLButtonElement>('#upload-listing-image')!.click();
    const retry = http().expectOne(
      `${base}/v1/provider/listings/${listingId}/media`
    );
    retry.flush({ media: { mediaId: 'm1' }, listingVersion: 'AAAAAAAAAAI=' });

    // Success clears the preview, re-reads the media list and the listing.
    http()
      .expectOne(`${base}/v1/provider/listings/${listingId}/media`)
      .flush([
        { mediaId: 'm1', listingId, mediaType: 'image/png', sortOrder: 0 }
      ]);
    http()
      .expectOne(
        `${base}/v1/provider/listings/${listingId}/media/m1/content`
      )
      .flush(new Blob([new Uint8Array([137, 80, 78, 71])]));
    http()
      .expectOne(`${base}/v1/provider/listings/${listingId}`)
      .flush({ success: true, data: { ...listing, version: 'AAAAAAAAAAI=' } });
    fixture.detectChanges();

    expect(el.textContent).toContain('Image uploaded');
    expect(el.querySelector('figure.preview')).toBeNull();
  });

  it('rejects a non-image choice before sending anything', () => {
    const fixture = open();
    const el: HTMLElement = fixture.nativeElement;
    const input = el.querySelector<HTMLInputElement>('#listing-image')!;

    const text = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    Object.defineProperty(input, 'files', {
      value: [text],
      configurable: true
    });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(el.textContent).toContain('Choose an image file');
    expect(el.querySelector('#upload-listing-image')).toBeNull();
  });
});
