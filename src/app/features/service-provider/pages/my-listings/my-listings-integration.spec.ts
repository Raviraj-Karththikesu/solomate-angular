import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';

import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';

import {
  beforeEach,
  afterEach,
  describe,
  expect,
  it
} from 'vitest';

import { API_CONFIG } from '../../../../core/config/api.config';
import { ROLES, type AuthState } from '../../../../core/models/auth.models';
import { AuthService } from '../../../../core/services/auth.service';

import { MyListings } from './my-listings';

describe('My Listings API integration', () => {

  const base = 'https://localhost:7120/api/v1';

  const providerId =
    '22222222-2222-4222-8222-222222222222';

  const categoryId =
    '33333333-3333-4333-8333-333333333333';

  const session = signal<AuthState>({
    status: 'anonymous'
  });

  function authenticate(
    role: typeof ROLES.provider | typeof ROLES.administrator
      = ROLES.provider
  ) {

    session.set({
      status: 'authenticated',
      user: {
        userId: '11111111-1111-4111-8111-111111111111',
        fullName: 'Test user',
        email: 'provider@example.invalid',
        role,
        isEmailVerified: true
      },
      accessTokenExpiresAt: Date.now() + 60000,
      refreshTokenExpiresAt: Date.now() + 120000
    });
  }

  function row(index: number) {

    return {
      listingId:
        `44444444-4444-4444-8444-${String(index).padStart(12, '0')}`,
      providerId,
      categoryId,
      title: `Test listing ${index}`,
      listingType: 'Test type',
      description: null,
      locationLabel: null,
      priceMin: null,
      priceMax: null,
      currencyCode: null,
      status: 'Draft',
      version: 'AAAAAAAAAAA=',
      reviewFeedback: null,
      updatedAt: '2026-11-01T10:00:00Z'
    };

  }

  function http() {
    return TestBed.inject(HttpTestingController);
  }

  function create() {

    const fixture = TestBed.createComponent(MyListings);
    fixture.detectChanges();

    return fixture;
  }

  function requests(page = 1, size = 20) {

    const listing = http().expectOne(request =>
      request.url === `${base}/provider/listings`
    );

    expect(listing.request.method).toBe('GET');
    expect(listing.request.params.get('page')).toBe(String(page));
    expect(listing.request.params.get('pageSize')).toBe(String(size));

    return {

      listing,

      category: http().expectOne(
        `${base}/service-categories`
      ),

      summary: http().expectOne(
        `${base}/provider/dashboard/summary`
      )

    };
  }

  function respond(
    page = 1,
    size = 20,
    total = 1,
    foreign = false
  ) {

    const pending = requests(page, size);

    const offset = (page - 1) * size;

    const items = Array.from({
      length: Math.min(
        size,
        Math.max(0, total - offset)
      )
    }, (_, index) => row(offset + index + 1));

    pending.listing.flush({

      success: true,

      data: {
        page,
        pageSize: size,
        totalCount: total,
        items: foreign
          ? items.map(item => ({
              ...item,
              providerId:
                '99999999-9999-4999-8999-999999999999'
            }))
          : items
      }

    });

    pending.category.flush({
      success: true,
      data: [{
        categoryId,
        name: 'Test category',
        slug: 'test-category',
        isActive: true
      }]
    });

    pending.summary.flush({
      success: true,
      data: {
        providerId,
        businessName: 'Test business',
        profileStatus: 'Approved',
        totalListings: total,
        publishedListings: 0,
        pendingReviewListings: 0,
        draftListings: total,
        changesRequestedListings: 0,
        rejectedListings: 0,
        archivedListings: 0,
        unpublishedListings: 0
      }
    });

  }

  beforeEach(async () => {

    session.set({ status: 'anonymous' });

    await TestBed.configureTestingModule({

      imports: [MyListings],

      providers: [

        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),

        {
          provide: API_CONFIG,
          useValue: {
            baseUrl: 'https://localhost:7120/api'
          }
        },

        {
          provide: AuthService,
          useValue: {
            state: session.asReadonly()
          }
        }

      ]

    }).compileComponents();

  });

  afterEach(() => {
    http().verify();
  });

  it('loads listings, category names and statistics', () => {

    authenticate();

    const fixture = create();

    expect(fixture.componentInstance.view().kind)
      .toBe('loading');

    respond();

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('.listing-row').length)
      .toBe(1);

    expect(root.textContent).toContain('Test listing 1');
    expect(root.textContent).toContain('Test category');

    expect(
      root.querySelector('.stat-card strong')?.textContent?.trim()
    ).toBe('1');

    expect(
      root.querySelector('.listing-row a')?.getAttribute('href')
    ).toBe(`/service-provider/my-listings/${row(1).listingId}`);

    expect(root.querySelector('sm-pagination'))
      .not.toBeNull();

  });

  it('requests the selected backend page', () => {

    authenticate();

    const fixture = create();

    respond(1, 20, 21);
    fixture.detectChanges();

    fixture.componentInstance.goToPage(2);
    fixture.detectChanges();

    respond(2, 20, 21);
    fixture.detectChanges();

    expect(fixture.componentInstance.loadedPage()?.page)
      .toBe(2);

    expect(fixture.componentInstance.displayListings()?.length)
      .toBe(1);

  });

  it('resets pagination when page size changes', () => {

    authenticate();

    const fixture = create();

    respond(1, 20, 21);
    fixture.detectChanges();

    fixture.componentInstance.goToPage(2);
    fixture.detectChanges();

    respond(2, 20, 21);
    fixture.detectChanges();

    fixture.componentInstance.changePageSize(10);
    fixture.detectChanges();

    respond(1, 10, 21);
    fixture.detectChanges();

    expect(fixture.componentInstance.loadedPage()?.page)
      .toBe(1);

    expect(fixture.componentInstance.loadedPage()?.pageSize)
      .toBe(10);

  });

  it('does not load anonymous listing data', () => {

    const fixture = create();

    http().expectNone(() => true);

    expect(fixture.componentInstance.view().kind)
      .toBe('unavailable');

  });

  it('does not load provider listings for administrators', () => {

    authenticate(ROLES.administrator);

    const fixture = create();

    http().expectNone(() => true);

    expect(fixture.componentInstance.displayListings())
      .toBeNull();

  });

  it('distinguishes a genuine empty result from unavailable data', () => {

    authenticate();

    const fixture = create();

    respond(1, 20, 0);
    fixture.detectChanges();

    expect(fixture.componentInstance.displayListings())
      .toEqual([]);

    expect(fixture.nativeElement.textContent)
      .toContain('No listings yet.');

  });

  it('rejects listings belonging to another provider', () => {

    authenticate();

    const fixture = create();

    respond(1, 20, 1, true);
    fixture.detectChanges();

    expect(fixture.componentInstance.view().kind)
      .toBe('error');

    expect(fixture.componentInstance.displayListings())
      .toBeNull();

    expect(
      fixture.nativeElement.querySelectorAll('.listing-row').length
    ).toBe(0);

  });

  it('handles authorization failure safely', () => {

    authenticate();

    const fixture = create();

    const pending = requests();

    pending.listing.flush(
      { detail: 'PRIVATE TEST DETAILS' },
      { status: 403, statusText: 'Forbidden' }
    );

    fixture.detectChanges();

    expect(fixture.nativeElement.textContent)
      .toContain('You do not have access');

    expect(fixture.nativeElement.textContent)
      .not.toContain('PRIVATE TEST DETAILS');

    expect(pending.category.cancelled).toBe(true);
    expect(pending.summary.cancelled).toBe(true);

  });

  it('cancels pending requests when the session clears', () => {

    authenticate();

    const fixture = create();

    const pending = requests();

    session.set({ status: 'anonymous' });

    fixture.detectChanges();

    expect(pending.listing.cancelled).toBe(true);
    expect(pending.category.cancelled).toBe(true);
    expect(pending.summary.cancelled).toBe(true);

    expect(fixture.componentInstance.view().kind)
      .toBe('unavailable');

  });

  it('removes loaded data and filters when the session clears', () => {

    authenticate();

    const fixture = create();

    respond();
    fixture.detectChanges();

    fixture.componentInstance.search.set('Test');

    session.set({ status: 'anonymous' });
    fixture.detectChanges();

    expect(fixture.componentInstance.displayListings())
      .toBeNull();

    expect(fixture.componentInstance.displaySummary())
      .toBeNull();

    expect(fixture.componentInstance.displayCategories())
      .toEqual([]);

    expect(fixture.componentInstance.search())
      .toBe('');

    expect(fixture.nativeElement.textContent)
      .not.toContain('Test listing 1');

  });

});
