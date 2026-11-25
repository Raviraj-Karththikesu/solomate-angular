import {
  TestBed, type ComponentFixture,
} from '@angular/core/testing';
import { signal, type WritableSignal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ActivatedRoute, convertToParamMap, provideRouter,
} from '@angular/router';
import { BehaviorSubject, Subject } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import {
  ROLES, type AuthState,
} from '../../../core/models/auth.models';

import { AdminCategoryDetails } from './admin-category-details';
import { AdminCategoriesService } from './admin-categories.service';
import type { AdminCategory } from './admin-categories.models';

describe('Category details and mutation UI', () => {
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

  let session: WritableSignal<AuthState>;
  let fixture: ComponentFixture<AdminCategoryDetails>;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let reads: Subject<AdminCategory>[];
  let writes: Subject<AdminCategory>[];
  let routePath: string;

  const getCategoryById = vi.fn();
  const createCategory = vi.fn();
  const updateCategory = vi.fn();
  const setCategoryStatus = vi.fn();

  beforeEach(() => {
    session = signal<AuthState>({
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

    params = new BehaviorSubject(convertToParamMap({ id }));
    routePath = 'categories/:id';
    reads = [];
    writes = [];

    getCategoryById.mockReset();
    getCategoryById.mockImplementation(() => {
      const request = new Subject<AdminCategory>();
      reads.push(request);
      return request;
    });

    for (const mock of [
      createCategory, updateCategory, setCategoryStatus,
    ]) {
      mock.mockReset();
      mock.mockImplementation(() => {
        const request = new Subject<AdminCategory>();
        writes.push(request);
        return request;
      });
    }

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            get snapshot() {
              return {
                paramMap: params.value,
                routeConfig: { path: routePath },
              };
            },
            paramMap: params,
          },
        },
        {
          provide: AuthService,
          useValue: {
            state: session.asReadonly(),
            currentState: () => session(),
          },
        },
        {
          provide: AdminCategoriesService,
          useValue: {
            getCategoryById,
            createCategory,
            updateCategory,
            setCategoryStatus,
          },
        },
      ],
    });
  });

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function findButton(label: string) {
    return Array.from(root().querySelectorAll('button'))
      .find(b => b.textContent?.trim() === label);
  }

  function button(label: string): HTMLButtonElement {
    const result = findButton(label);
    expect(result).toBeDefined();
    return result!;
  }

  async function start(create = false): Promise<void> {
    if (create) {
      routePath = 'categories/new';
      params.next(convertToParamMap({}));
    }

    fixture = TestBed.createComponent(AdminCategoryDetails);
    fixture.detectChanges();
    await fixture.whenStable();

    const dialog = root().querySelector('dialog')!;

    Object.defineProperties(dialog, {
      showModal: {
        value: vi.fn(() => { dialog.open = true; }),
      },
      close: {
        value: vi.fn(() => { dialog.open = false; }),
      },
    });

    fixture.detectChanges();
  }

  async function respond(value = category): Promise<void> {
    const request = reads[reads.length - 1];
    request.next(value);
    request.complete();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function enter(field: string, value: string) {
    const input = root().querySelector<HTMLInputElement>(
      'input[name="' + field + '"]',
    )!;

    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function open(label: string): void {
    button(label).click();
    fixture.detectChanges();
    expect(root().querySelector('dialog')?.open).toBe(true);
  }

  function submit(): void {
    button('Confirm action').click();
    fixture.detectChanges();
  }

  it('loads category details by identifier', async () => {
    await start();
    expect(getCategoryById).toHaveBeenCalledWith(id);
  });

  it('blocks anonymous access', async () => {
    session.set({ status: 'anonymous' });
    await start();
    expect(getCategoryById).not.toHaveBeenCalled();
  });

  it('blocks invalid detail identifiers', async () => {
    params.next(convertToParamMap({ id: 'invalid' }));
    await start();
    expect(getCategoryById).not.toHaveBeenCalled();
  });

  it('shows immutable slug and safety rule as read-only', async () => {
    await start();
    await respond({ ...category, safetyRuleCode: 'TEST_RULE' });

    expect(root().textContent).toContain('test-category');
    expect(root().textContent).toContain('TEST_RULE');
    expect(root().querySelector('input[name="categorySlug"]')).toBeNull();
    expect(root().querySelector('input[name="safetyRuleCode"]')).toBeNull();
  });

  it('disables unchanged category names', async () => {
    await start();
    await respond();
    expect(button('Save category name').disabled).toBe(true);
  });

  it('rejects blank category names', async () => {
    await start();
    await respond();
    await enter('categoryName', '   ');
    expect(button('Save category name').disabled).toBe(true);
  });

  it('creates only after confirmation and prevents duplicate creation', async () => {
    await start(true);

    await enter('categoryName', 'Test Category');
    await enter('categorySlug', 'test-category');

    open('Create category');
    expect(createCategory).not.toHaveBeenCalled();

    submit();
    button('Confirm action').click();

    expect(createCategory).toHaveBeenCalledOnce();
    expect(createCategory).toHaveBeenCalledWith(
      category.name, category.slug,
    );

    writes[0].next(category);
    writes[0].complete();
    fixture.detectChanges();

    expect(root().textContent).toContain(
      'Inactive category created successfully.',
    );

    expect(findButton('Create category')).toBeUndefined();
  });

  it('rejects invalid creation slug', async () => {
    await start(true);
    await enter('categoryName', 'Test Category');
    await enter('categorySlug', 'INVALID SLUG');

    expect(button('Create category').disabled).toBe(true);
    expect(createCategory).not.toHaveBeenCalled();
  });

  it('does not replay uncertain creation automatically', async () => {
    await start(true);
    await enter('categoryName', category.name);
    await enter('categorySlug', category.slug);

    open('Create category');
    submit();

    writes[0].error(new HttpErrorResponse({ status: 503 }));
    fixture.detectChanges();

    expect(findButton('Create category')).toBeUndefined();
    expect(createCategory).toHaveBeenCalledOnce();
  });

  it('cancels name change without mutation', async () => {
    await start();
    await respond();
    await enter('categoryName', 'Updated Category');

    open('Save category name');
    button('Cancel').click();

    fixture.detectChanges();
    expect(updateCategory).not.toHaveBeenCalled();
  });

  it('updates a name using the loaded category version', async () => {
    await start();
    await respond();
    await enter('categoryName', 'Updated Category');

    open('Save category name');
    submit();

    expect(updateCategory).toHaveBeenCalledOnce();
    expect(updateCategory).toHaveBeenCalledWith(
      category, 'Updated Category',
    );

    writes[0].next({
      ...category,
      name: 'Updated Category',
      version: 'AAAAAAAAAAI=',
    });

    writes[0].complete();
    fixture.detectChanges();

    expect(getCategoryById).toHaveBeenCalledTimes(2);
    expect(findButton('Save category name')).toBeUndefined();
  });

  it('requests activation only after confirmation', async () => {
    await start();
    await respond();

    open('Request activation');
    expect(setCategoryStatus).not.toHaveBeenCalled();

    submit();

    expect(setCategoryStatus).toHaveBeenCalledWith(
      category, true,
    );
  });

  it('suppresses activation of safety-rule categories', async () => {
    await start();
    await respond({ ...category, safetyRuleCode: 'TEST_RULE' });

    expect(findButton('Request activation')).toBeUndefined();

    expect(root().textContent).toContain(
      'Activation is unavailable',
    );
  });

  it('requests deactivation without assuming listing eligibility', async () => {
    await start();

    const active = { ...category, isActive: true };

    await respond(active);
    open('Request deactivation');
    submit();

    expect(setCategoryStatus).toHaveBeenCalledWith(
      active, false,
    );
  });

  it.each([409, 503])(
    'requires fresh details after mutation error %s',
    async status => {
      await start();
      await respond();

      open('Request activation');
      submit();

      writes[0].error(new HttpErrorResponse({ status }));
      fixture.detectChanges();

      expect(findButton('Request activation')).toBeUndefined();

      button('Reload category details').click();
      fixture.detectChanges();

      expect(getCategoryById).toHaveBeenCalledTimes(2);
      expect(setCategoryStatus).toHaveBeenCalledOnce();
    },
  );

  it('clears category data after logout', async () => {
    await start();
    await respond();

    session.set({ status: 'anonymous' });
    fixture.detectChanges();

    expect(root().textContent).not.toContain(category.slug);
    expect(findButton('Request activation')).toBeUndefined();
  });

  it('cancels pending mutations after logout', async () => {
    await start();
    await respond();

    open('Request activation');
    submit();

    session.set({ status: 'anonymous' });
    fixture.detectChanges();

    expect(writes[0].observed).toBe(false);
    expect(root().querySelector('dialog')?.open).toBe(false);
  });

  it('discards stale confirmation on route change', async () => {
    await start();
    await respond();

    open('Request activation');

    params.next(convertToParamMap({ id: other }));
    fixture.detectChanges();

    expect(root().querySelector('dialog')?.open).toBe(false);
    expect(getCategoryById).toHaveBeenLastCalledWith(other);
    expect(setCategoryStatus).not.toHaveBeenCalled();
  });

  it('does not render unsupported deletion controls', async () => {
    await start();
    await respond();

    expect(findButton('Delete category')).toBeUndefined();
  });

  it('cancels unfinished reads on destruction', async () => {
    await start();
    fixture.destroy();
    expect(reads[0].observed).toBe(false);
  });
});