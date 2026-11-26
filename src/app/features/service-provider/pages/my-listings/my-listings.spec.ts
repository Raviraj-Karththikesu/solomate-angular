import { API_CONFIG } from '../../../../core/config/api.config';
import { provideRouter } from '@angular/router';
import { beforeEach as configureTestRouter } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect } from 'vitest';
import { MyListings } from './my-listings';

describe('MyListings', () => {

  configureTestRouter(() => {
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


  const sampleListings = [
    {
      listingId: 'test-1',
      categoryId: 'category-1',
      title: 'Test pottery',
      status: 'Published',
      updatedAt: '2026-11-01T10:00:00Z'
    },
    {
      listingId: 'test-2',
      categoryId: 'category-2',
      title: 'Test weaving',
      status: 'Draft',
      updatedAt: '2026-11-02T10:00:00Z'
    }
  ];

  it('renders the listings layout without fake data', () => {
    const fixture = TestBed.createComponent(MyListings);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('h1')?.textContent)
      .toContain('My Listings');

    expect(root.querySelectorAll('.stat-card').length)
      .toBe(4);

    expect(root.textContent)
      .toContain('Listings unavailable');

    expect(root.querySelectorAll('.listing-row').length)
      .toBe(0);
  });

  it('renders supplied listings', () => {
    const fixture = TestBed.createComponent(MyListings);

    fixture.componentRef.setInput(
      'listings',
      sampleListings
    );

    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelectorAll('.listing-row').length
    ).toBe(2);
  });

  it('filters loaded listings by search, category and status', () => {
    const fixture = TestBed.createComponent(MyListings);

    fixture.componentRef.setInput(
      'listings',
      sampleListings
    );

    fixture.detectChanges();

    const component = fixture.componentInstance;

    component.search.set('pottery');
    expect(component.filteredListings().length).toBe(1);

    component.clearFilters();
    component.category.set('category-2');

    expect(component.filteredListings()[0]?.listingId)
      .toBe('test-2');

    component.clearFilters();
    component.status.set('Published');

    expect(component.filteredListings()[0]?.listingId)
      .toBe('test-1');

    component.clearFilters();

    expect(component.filteredListings().length).toBe(2);
  });

  it('renders the loaded empty state', () => {
    const fixture = TestBed.createComponent(MyListings);

    fixture.componentRef.setInput('listings', []);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent)
      .toContain('No matching listings.');
  });

});
