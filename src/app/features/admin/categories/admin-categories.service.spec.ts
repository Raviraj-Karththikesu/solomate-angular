import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  provideHttpClientTesting, HttpTestingController,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';

import { API_CONFIG } from '../../../core/config/api.config';
import { AuthService } from '../../../core/services/auth.service';
import { ROLES, type AuthState } from '../../../core/models/auth.models';

import { AdminCategoriesService } from './admin-categories.service';

import {
  type AdminCategory,
  DEFAULT_CATEGORY_QUERY,
  validCategoryId,
  validCategoryName,
  validCategorySlug,
  validCategoryVersion,
  validateCategoryQuery,
  parseCategory,
  parseCategoryPage,
  createCategoryRequest,
  updateCategoryRequest,
  categoryStatusRequest,
} from './admin-categories.models';

const id = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';

const category: AdminCategory = {
  categoryId: id,
  name: 'Test Category',
  slug: 'test-category',
  isActive: false,
  safetyRuleCode: null,
  createdAt: '2026-11-24T08:00:00Z',
  updatedAt: '2026-11-24T08:00:00Z',
  version: 'AAAAAAAAAAE=',
};

const page = {
  items: [category],
  totalCount: 1,
  page: 1,
  pageSize: 20,
};

describe('Category contracts', () => {
  it('accepts valid identifiers', () => {
    expect(validCategoryId(id)).toBe(true);
  });

  it('rejects empty identifiers', () => {
    expect(validCategoryId('00000000-0000-0000-0000-000000000000'))
      .toBe(false);
  });

  it.each(['', '   ', 'a'.repeat(101), 'name\nvalue'])(
    'rejects invalid category names: %s',
    value => expect(validCategoryName(value)).toBe(false),
  );

  it.each(['', 'UPPER', 'bad slug', '-bad', 'bad-', 'bad--slug', 'a'.repeat(101)])(
    'rejects invalid slugs: %s',
    value => expect(validCategorySlug(value)).toBe(false),
  );

  it('accepts lowercase numeric hyphenated slugs', () => {
    expect(validCategorySlug('local-service-2')).toBe(true);
  });

  it('accepts a canonical eight-byte version', () => {
    expect(validCategoryVersion(category.version)).toBe(true);
  });

  it.each(['', 'AAAA', 'AAAAAAAAAAF=', 'not-base64'])(
    'rejects invalid versions: %s',
    value => expect(validCategoryVersion(value)).toBe(false),
  );

  it('projects only approved DTO fields', () => {
    expect(parseCategory({ ...category, privateData: 'hidden' }))
      .toEqual(category);
  });

  it('rejects invalid category statuses', () => {
    expect(() => parseCategory({ ...category, isActive: 'false' }))
      .toThrow();
  });

  it('rejects reversed timestamps', () => {
    expect(() => parseCategory({
      ...category, updatedAt: '2020-01-01T00:00:00Z',
    })).toThrow();
  });

  it('parses a direct category page', () => {
    expect(parseCategoryPage(page)).toEqual(page);
  });

  it('rejects duplicate category identifiers', () => {
    expect(() => parseCategoryPage({
      ...page, totalCount: 2, items: [category, category],
    })).toThrow();
  });

  it('rejects an oversized page', () => {
    expect(() => parseCategoryPage({
      ...page, pageSize: 101,
    })).toThrow();
  });

  it('rejects overflowing pagination', () => {
    expect(() => validateCategoryQuery({
      page: 2147483647, pageSize: 100,
    })).toThrow();
  });

  it('rejects excessive search length', () => {
    expect(() => validateCategoryQuery({
      ...DEFAULT_CATEGORY_QUERY, search: 'a'.repeat(101),
    })).toThrow();
  });

  it('creates only name and slug fields', () => {
    expect(createCategoryRequest(' Test Category ', category.slug))
      .toEqual({ name: category.name, slug: category.slug });
  });

  it('updates only name and concurrency version', () => {
    expect(updateCategoryRequest(category, 'Updated Category'))
      .toEqual({
        name: 'Updated Category',
        expectedVersion: category.version,
      });
  });

  it('rejects unchanged names', () => {
    expect(() => updateCategoryRequest(category, category.name))
      .toThrow();
  });

  it('rejects unchanged status', () => {
    expect(() => categoryStatusRequest(category, false)).toThrow();
  });

  it('rejects activation of safety-rule categories', () => {
    expect(() => categoryStatusRequest({
      ...category, safetyRuleCode: 'RULE',
    }, true)).toThrow();
  });

  it('leaves approved slug eligibility to the backend', () => {
    expect(categoryStatusRequest(category, true)).toEqual({
      isActive: true,
      expectedVersion: category.version,
    });
  });

  it('allows a deactivation request without inferring listing eligibility', () => {
    expect(categoryStatusRequest({
      ...category, isActive: true,
    }, false)).toEqual({
      isActive: false,
      expectedVersion: category.version,
    });
  });
});

describe('Category HTTP service', () => {
  const base = 'https://localhost:7120/api/v1/admin/service-categories';

  let service: AdminCategoriesService;
  let http: HttpTestingController;

  const session = signal<AuthState>({ status: 'anonymous' });

  beforeEach(() => {
    session.set({
      status: 'authenticated',
      user: {
        userId: other,
        fullName: 'Test Administrator',
        email: 'admin@example.invalid',
        role: ROLES.administrator,
        isEmailVerified: true,
      },
      accessTokenExpiresAt: Date.now() + 60000,
      refreshTokenExpiresAt: Date.now() + 120000,
    });

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: API_CONFIG,
          useValue: { baseUrl: 'https://localhost:7120/api' },
        },
        {
          provide: AuthService,
          useValue: {
            state: session.asReadonly(),
            currentState: () => session(),
          },
        },
      ],
    });

    service = TestBed.inject(AdminCategoriesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('retrieves categories with supported filters only', () => {
    const next = vi.fn();

    service.getCategories({
      ...DEFAULT_CATEGORY_QUERY,
      search: ' Test ',
      isActive: false,
    }).subscribe(next);

    const req = http.expectOne(r => r.url === base);

    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('pageSize')).toBe('20');
    expect(req.request.params.get('search')).toBe('Test');
    expect(req.request.params.get('isActive')).toBe('false');
    expect(req.request.params.has('sort')).toBe(false);

    req.flush(page);
    expect(next).toHaveBeenCalledWith(page);
  });

  it('retrieves a category by identifier', () => {
    const next = vi.fn();
    service.getCategoryById(id).subscribe(next);

    const req = http.expectOne(`${base}/${id}`);
    expect(req.request.method).toBe('GET');

    req.flush(category);
    expect(next).toHaveBeenCalledWith(category);
  });

  it('blocks anonymous requests', () => {
    session.set({ status: 'anonymous' });
    const error = vi.fn();

    service.getCategories(DEFAULT_CATEGORY_QUERY).subscribe({ error });

    expect(error).toHaveBeenCalledOnce();
    http.expectNone(() => true);
  });

  it('rejects a mismatched category identifier', () => {
    const error = vi.fn();
    service.getCategoryById(id).subscribe({ error });

    http.expectOne(`${base}/${id}`).flush({
      ...category, categoryId: other,
    });

    expect(error).toHaveBeenCalledOnce();
  });

  it('creates a category without client-controlled status', () => {
    const next = vi.fn();

    service.createCategory(category.name, category.slug)
      .subscribe(next);

    const req = http.expectOne(base);

    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      name: category.name, slug: category.slug,
    });

    req.flush(category, {
      status: 201, statusText: 'Created',
    });

    expect(next).toHaveBeenCalledWith(category);
  });

  it('rejects an unexpectedly active created category', () => {
    const error = vi.fn();
    service.createCategory(category.name, category.slug)
      .subscribe({ error });

    http.expectOne(base).flush({
      ...category, isActive: true,
    });

    expect(error).toHaveBeenCalledOnce();
  });

  it('updates name using PATCH and expected version', () => {
    const next = vi.fn();

    service.updateCategory(category, 'Updated Category')
      .subscribe(next);

    const req = http.expectOne(`${base}/${id}`);

    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({
      name: 'Updated Category',
      expectedVersion: category.version,
    });

    const updated = {
      ...category,
      name: 'Updated Category',
      version: 'AAAAAAAAAAI=',
    };

    req.flush(updated);
    expect(next).toHaveBeenCalledWith(updated);
  });

  it('requests status changes using the dedicated endpoint', () => {
    const next = vi.fn();

    service.setCategoryStatus(category, true).subscribe(next);

    const req = http.expectOne(`${base}/${id}/status`);

    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({
      isActive: true,
      expectedVersion: category.version,
    });

    const updated = {
      ...category,
      isActive: true,
      version: 'AAAAAAAAAAI=',
    };

    req.flush(updated);
    expect(next).toHaveBeenCalledWith(updated);
  });

  it('rejects an unchanged mutation version', () => {
    const error = vi.fn();

    service.updateCategory(category, 'Updated Category')
      .subscribe({ error });

    http.expectOne(`${base}/${id}`).flush({
      ...category, name: 'Updated Category',
    });

    expect(error).toHaveBeenCalledOnce();
  });

  it('does not retry a conflicting status mutation', () => {
    const error = vi.fn();

    service.setCategoryStatus(category, true).subscribe({ error });

    http.expectOne(`${base}/${id}/status`).flush(
      {},
      { status: 409, statusText: 'Conflict' },
    );

    expect(error).toHaveBeenCalledOnce();
    http.expectNone(`${base}/${id}/status`);
  });

  it('rejects changed immutable slug in mutation response', () => {
    const error = vi.fn();

    service.updateCategory(category, 'Updated Category')
      .subscribe({ error });

    http.expectOne(`${base}/${id}`).flush({
      ...category,
      name: 'Updated Category',
      slug: 'unexpected-slug',
      version: 'AAAAAAAAAAI=',
    });

    expect(error).toHaveBeenCalledOnce();
  });

  it('rejects safety-rule activation before sending a request', () => {
    const error = vi.fn();

    service.setCategoryStatus({
      ...category, safetyRuleCode: 'RULE',
    }, true).subscribe({ error });

    expect(error).toHaveBeenCalledOnce();
    http.expectNone(() => true);
  });
});