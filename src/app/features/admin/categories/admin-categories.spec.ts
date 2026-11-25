import { provideRouter } from '@angular/router';
import {
  TestBed, type ComponentFixture,
} from '@angular/core/testing';

import { signal, type WritableSignal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject } from 'rxjs';
import { By } from '@angular/platform-browser';

import { AuthService } from '../../../core/services/auth.service';
import {
  ROLES, type AuthState,
} from '../../../core/models/auth.models';
import { Pagination } from '../../../shared/components/pagination/pagination';

import { AdminCategories } from './admin-categories';
import { AdminCategoriesService } from './admin-categories.service';
import {
  DEFAULT_CATEGORY_QUERY,
  type AdminCategory,
  type AdminCategoryPage,
} from './admin-categories.models';

describe('Admin category list component', () => {
  let session: WritableSignal<AuthState>;
  let fixture: ComponentFixture<AdminCategories>;
  let requests: Subject<AdminCategoryPage>[];

  const getCategories = vi.fn();

  const category: AdminCategory = {
    categoryId: '00000000-0000-4000-8000-000000000001',
    name: 'Test Category',
    slug: 'test-category',
    isActive: false,
    safetyRuleCode: null,
    createdAt: '2026-11-24T08:00:00Z',
    updatedAt: '2026-11-24T08:00:00Z',
    version: 'AAAAAAAAAAE=',
  };

  beforeEach(() => {
    session = signal<AuthState>({
      status: 'authenticated',
      user: {
        userId: '00000000-0000-4000-8000-000000000002',
        fullName: 'Test Administrator',
        email: 'admin@example.invalid',
        role: ROLES.administrator,
        isEmailVerified: true,
      },
      accessTokenExpiresAt: Date.now() + 60000,
      refreshTokenExpiresAt: Date.now() + 120000,
    });

    requests = [];

    getCategories.mockReset();
    getCategories.mockImplementation(() => {
      const request = new Subject<AdminCategoryPage>();
      requests.push(request);
      return request;
    });

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            state: session.asReadonly(),
            currentState: () => session(),
          },
        },
        {
          provide: AdminCategoriesService,
          useValue: { getCategories },
        },
      ],
    });
  });

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  async function start(): Promise<void> {
    fixture = TestBed.createComponent(AdminCategories);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function respond(
    items = [category],
    totalCount = items.length,
  ): void {
    const request = requests[requests.length - 1];

    request.next({
      items,
      totalCount,
      page: 1,
      pageSize: 20,
    });

    request.complete();
    fixture.detectChanges();
  }

  function submitFilters(): void {
    root().querySelector('form')!.dispatchEvent(
      new Event('submit', {
        bubbles: true,
        cancelable: true,
      }),
    );

    fixture.detectChanges();
  }

  it('loads default server pagination', async () => {
    await start();
    expect(getCategories).toHaveBeenCalledOnce();
    expect(getCategories).toHaveBeenCalledWith(
      DEFAULT_CATEGORY_QUERY,
    );
  });

  it('shows loading without fabricated category rows', async () => {
    await start();
    expect(root().querySelector('sm-loading-indicator'))
      .not.toBeNull();
    expect(root().querySelector('tbody')).toBeNull();
  });

  it('renders returned category name and slug', async () => {
    await start();
    respond();

    expect(root().querySelector('tbody')?.textContent)
      .toContain('Test Category');

    expect(root().querySelector('tbody')?.textContent)
      .toContain('test-category');
  });

  it.each([true, false])(
    'renders actual active state %s',
    async isActive => {
      await start();
      respond([{ ...category, isActive }]);

      expect(root().querySelector('sm-status-badge')?.textContent)
        .toContain(isActive ? 'Active' : 'Inactive');
    },
  );

  it('shows the genuine empty result', async () => {
    await start();
    respond([]);

    expect(root().textContent).toContain('No categories found');
    expect(root().textContent).toContain('0 matching categories');
  });

  it('blocks anonymous category access', async () => {
    session.set({ status: 'anonymous' });
    await start();

    expect(getCategories).not.toHaveBeenCalled();
    expect(root().textContent)
      .toContain('Category records unavailable');
  });

  it('clears category records after logout', async () => {
    await start();
    respond();

    session.set({ status: 'anonymous' });
    fixture.detectChanges();

    expect(root().textContent).not.toContain('Test Category');
  });

  it('cancels requests when the session ends', async () => {
    await start();

    const pending = requests[0];

    session.set({ status: 'anonymous' });
    fixture.detectChanges();

    expect(pending.observed).toBe(false);
  });

  it('cancels requests when destroyed', async () => {
    await start();
    fixture.destroy();

    expect(requests[0].observed).toBe(false);
  });

  it('sanitizes private error details', async () => {
    await start();

    requests[0].error(new HttpErrorResponse({
      status: 503,
      error: { title: 'private database error' },
    }));

    fixture.detectChanges();

    expect(root().textContent)
      .toContain('The service is temporarily unavailable.');

    expect(root().textContent)
      .not.toContain('private database error');
  });

  it.each([401, 403])(
    'suppresses retry for HTTP %s',
    async status => {
      await start();

      requests[0].error(new HttpErrorResponse({ status }));
      fixture.detectChanges();

      expect(root().querySelector('sm-error-state button'))
        .toBeNull();
    },
  );

  it('applies search and inactive filters', async () => {
    await start();

    const input = root().querySelector<HTMLInputElement>(
      'input[name="search"]',
    )!;

    input.value = ' Test ';
    input.dispatchEvent(new Event('input', { bubbles: true }));

    const select = root().querySelector<HTMLSelectElement>(
      'select[name="activeFilter"]',
    )!;

    select.value = 'false';
    select.dispatchEvent(new Event('change', { bubbles: true }));

    submitFilters();

    expect(getCategories).toHaveBeenLastCalledWith({
      ...DEFAULT_CATEGORY_QUERY,
      search: 'Test',
      isActive: false,
    });
  });

  it('resets the requested filters', async () => {
    await start();

    const reset = Array.from(root().querySelectorAll('button'))
      .find(b => b.textContent?.trim() === 'Reset');

    expect(reset).toBeDefined();
    reset!.click();
    fixture.detectChanges();

    expect(getCategories).toHaveBeenLastCalledWith(
      DEFAULT_CATEGORY_QUERY,
    );
  });

  it('requests the selected server page', async () => {
    await start();
    respond([category], 41);

    fixture.debugElement.query(By.directive(Pagination))
      .componentInstance.pageChange.emit(2);

    expect(getCategories).toHaveBeenLastCalledWith({
      ...DEFAULT_CATEGORY_QUERY,
      page: 2,
    });
  });

  it('resets page when page size changes', async () => {
    await start();
    respond([category], 41);

    fixture.debugElement.query(By.directive(Pagination))
      .componentInstance.pageSizeChange.emit(50);

    expect(getCategories).toHaveBeenLastCalledWith({
      ...DEFAULT_CATEGORY_QUERY,
      pageSize: 50,
    });
  });

  it('does not expose unsupported mutations in the list', async () => {
    await start();
    respond();

    expect(root().querySelector('tbody button')).toBeNull();
    expect(root().textContent).not.toContain('Delete category');
  });
});