import { API_CONFIG } from '../../../../core/config/api.config';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import {
  describe,
  it,
  expect,
  beforeEach
} from 'vitest';

import { CreateListing } from './create-listing';

describe('CreateListing', () => {

  const categories = [
    {
      categoryId: 'test-active',
      name: 'Test active category',
      slug: 'test-active',
      isActive: true
    },
    {
      categoryId: 'test-inactive',
      name: 'Test inactive category',
      slug: 'test-inactive',
      isActive: false
    }
  ];

  beforeEach(async () => {

    await TestBed.configureTestingModule({
      imports: [CreateListing],
      providers: [
        provideRouter([]),
        {
          provide: API_CONFIG,
          useValue: { baseUrl: null }
        }
      ]
    }).compileComponents();

  });

  it('renders the four creation stages', () => {

    const fixture =
      TestBed.createComponent(CreateListing);

    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('h1')?.textContent)
      .toContain('Create New Listing');

    expect(root.querySelectorAll('.listing-steps li').length)
      .toBe(4);

    expect(root.querySelector('[aria-current="step"]')
      ?.textContent).toContain('Category');

  });

  it('does not fabricate categories or eligibility', () => {

    const fixture =
      TestBed.createComponent(CreateListing);

    fixture.detectChanges();

    expect(fixture.componentInstance.canCreate())
      .toBe(false);

    expect(fixture.nativeElement.querySelectorAll(
      'input[type="radio"]'
    ).length).toBe(0);

  });

  it('rejects category selection without business approval', () => {

    const fixture =
      TestBed.createComponent(CreateListing);

    fixture.componentRef.setInput('categories', categories);
    fixture.componentRef.setInput('profileStatus', 'Draft');

    fixture.detectChanges();

    fixture.componentInstance.selectCategory('test-active');

    expect(fixture.componentInstance.selectedCategory())
      .toBeNull();

  });

  it('allows only active categories for approved providers', () => {

    const fixture =
      TestBed.createComponent(CreateListing);

    fixture.componentRef.setInput('categories', categories);
    fixture.componentRef.setInput('profileStatus', 'Approved');

    fixture.detectChanges();

    const component = fixture.componentInstance;

    expect(component.activeCategories().length).toBe(1);

    component.selectCategory('test-inactive');

    expect(component.selectedCategory()).toBeNull();

    component.selectCategory('test-active');

    expect(component.selectedCategory()?.categoryId)
      .toBe('test-active');

    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll(
      'input[type="radio"]'
    ).length).toBe(1);

  });

  it('does not activate unavailable draft submission', () => {

    const fixture =
      TestBed.createComponent(CreateListing);

    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector(
      'button[type="submit"]'
    )).toBeNull();

    expect(fixture.nativeElement.querySelector(
      '.cancel-link'
    )).not.toBeNull();

  });

});
