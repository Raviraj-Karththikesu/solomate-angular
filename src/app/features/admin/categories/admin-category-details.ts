import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, DestroyRef,
  Injector, effect, inject, signal, untracked, viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ActivatedRoute, RouterLink,
} from '@angular/router';
import {
  takeUntilDestroyed, toSignal,
} from '@angular/core/rxjs-interop';
import type { Observable, Subscription } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import {
  ROLES, type AuthState,
} from '../../../core/models/auth.models';
import {
  normalizeHttpError, type CommonHttpError,
} from '../../../core/services/http-error';

import { Button } from '../../../shared/directives/button';
import { EmptyState } from '../../../shared/components/empty-state/empty-state';
import { ErrorState } from '../../../shared/components/error-state/error-state';
import { LoadingIndicator } from '../../../shared/components/loading-indicator/loading-indicator';
import { StatusBadge } from '../../../shared/components/status-badge/status-badge';
import { ConfirmationDialog } from '../../../shared/components/confirmation-dialog/confirmation-dialog';

import {
  type AdminCategory,
  validCategoryId,
  validCategoryName,
  validCategorySlug,
  validCategoryVersion,
  createCategoryRequest,
  updateCategoryRequest,
  categoryStatusRequest,
} from './admin-categories.models';

import { AdminCategoriesService } from './admin-categories.service';

type Action = 'create' | 'update' | 'activate' | 'deactivate';

type State =
  | { kind: 'unavailable' }
  | { kind: 'loading' }
  | { kind: 'create' }
  | { kind: 'created'; category: AdminCategory }
  | { kind: 'ready'; category: AdminCategory }
  | {
      kind: 'error';
      error: CommonHttpError;
      mutation: boolean;
    };

interface Confirmation {
  readonly action: Action;
  readonly session: AuthState;
  readonly routeId: string | null;
  readonly category?: AdminCategory;
  readonly name: string;
  readonly slug: string;
}

@Component({
  selector: 'sm-admin-category-details',
  imports: [
    DatePipe, FormsModule, RouterLink, Button,
    EmptyState, ErrorState, LoadingIndicator,
    StatusBadge, ConfirmationDialog,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sm-stack">
      <header class="sm-section-header">
        <a routerLink="/admin/categories">
          Back to Service Category Management
        </a>

        <h1 class="sm-section-heading">
          {{ creating() ? 'Create Service Category' : 'Category Details' }}
        </h1>
      </header>

      @if (notice()) {
        <p class="sm-card" role="status">{{ notice() }}</p>
      }

      @if (state(); as s) {
        @switch (s.kind) {
          @case ('unavailable') {
            <sm-empty-state
              title="Category details unavailable"
              description="An authenticated administrator session and valid route are required."
            />
          }

          @case ('loading') {
            <sm-loading-indicator
              presentation="section"
              text="Loading category details"
            />
          }

          @case ('error') {
            <section class="sm-card sm-stack">
              @if (s.mutation) {
                <h2>Category outcome could not be confirmed</h2>

                <p>
                  The operation may have completed.
                  Verify current records before submitting again.
                </p>
              }

              <sm-error-state
                [error]="s.error"
                [retryEnabled]="
                  !creating() &&
                  s.error.status !== 401 &&
                  s.error.status !== 403 &&
                  s.error.status !== 404
                "
                retryLabel="Reload category details"
                (retry)="load()"
              />
            </section>
          }

          @case ('create') {
            <section class="sm-card sm-stack">
              <h2>New category</h2>

              <p>
                New categories start inactive. After creating one,
                open it and choose Request activation to make it
                available to providers.
              </p>

              <label class="field">
                Category name (required)
                <input name="categoryName"
                  maxlength="100"
                  required
                  [(ngModel)]="name"
                  [disabled]="pending()" />
              </label>

              <label class="field">
                Category slug (required)
                <input name="categorySlug"
                  maxlength="100"
                  required
                  [(ngModel)]="slug"
                  [disabled]="pending()"
                  aria-describedby="slug-help" />
              </label>

              <p id="slug-help" class="sm-secondary-text">
                Use lowercase letters, numbers and single hyphens.
                The slug cannot be changed after creation.
              </p>

              <div>
                <button smButton="primary" type="button"
                  [disabled]="pending() || !canCreate()"
                  (click)="open('create')">
                  Create category
                </button>
              </div>
            </section>
          }

          @case ('created') {
            <section class="sm-card sm-stack">
              <h2>Category created</h2>
              <p>{{ s.category.name }}</p>

              <sm-status-badge
                text="Inactive"
                variant="neutral"
              />

              <a [routerLink]="[
                '/admin/categories', s.category.categoryId
              ]">
                View created category
              </a>
            </section>
          }

          @case ('ready') {
            <section class="sm-card sm-stack">
              <h2>{{ s.category.name }}</h2>

              <sm-status-badge
                [text]="s.category.isActive ? 'Active' : 'Inactive'"
                [variant]="s.category.isActive ? 'success' : 'neutral'"
              />

              <dl class="details-grid">
                <div>
                  <dt>Category ID</dt>
                  <dd>{{ s.category.categoryId }}</dd>
                </div>

                <div>
                  <dt>Slug (read-only)</dt>
                  <dd>{{ s.category.slug }}</dd>
                </div>

                <div>
                  <dt>Safety rule (read-only)</dt>
                  <dd>{{ s.category.safetyRuleCode ?? 'None' }}</dd>
                </div>

                <div>
                  <dt>Created (UTC)</dt>
                  <dd>{{ s.category.createdAt |
                       date:'dd MMM yyyy, HH:mm':'UTC' }}</dd>
                </div>

                <div>
                  <dt>Updated (UTC)</dt>
                  <dd>{{ s.category.updatedAt |
                       date:'dd MMM yyyy, HH:mm':'UTC' }}</dd>
                </div>
              </dl>
            </section>

            <section class="sm-card sm-stack">
              <h2>Edit category name</h2>

              <label class="field">
                Category name (required)

                <input name="categoryName"
                  maxlength="100"
                  required
                  [(ngModel)]="name"
                  [disabled]="pending()" />
              </label>

              <div>
                <button smButton="primary" type="button"
                  [disabled]="pending() || !canUpdate(s.category)"
                  (click)="open('update')">
                  Save category name
                </button>
              </div>
            </section>

            <section class="sm-card sm-stack">
              <h2>Category status</h2>

              @if (s.category.isActive) {
                <p>
                  Deactivation is subject to backend checks
                  for existing provider listings.
                </p>

                <div>
                  <button smButton="danger" type="button"
                    [disabled]="pending() || !eligible(s.category)"
                    (click)="open('deactivate')">
                    Request deactivation
                  </button>
                </div>
              } @else if (s.category.safetyRuleCode === null) {
                <p>
                  Activating makes this category available to
                  providers when they set up a business or listing.
                </p>

                <div>
                  <button smButton="outline" type="button"
                    [disabled]="pending() || !eligible(s.category)"
                    (click)="open('activate')">
                    Request activation
                  </button>
                </div>
              } @else {
                <p>
                  Activation is unavailable for this
                  safety-rule category.
                </p>
              }
            </section>
          }
        }
      }

      <sm-confirmation-dialog
        [title]="dialogTitle()"
        [description]="dialogDescription()"
        confirmLabel="Confirm action"
        cancelLabel="Cancel"
        [variant]="dialogVariant()"
        [pending]="pending()"
        (confirm)="confirm()"
        (cancel)="cancel()"
      />
    </section>
  `,
  styles: `
    :host { display: block; min-inline-size: 0; }

    .details-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--sm-space-4);
    }

    dt { color: var(--sm-text-secondary); }

    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }

    .field {
      display: grid;
      gap: var(--sm-space-2);
      max-inline-size: 36rem;
    }

    input {
      box-sizing: border-box;
      width: 100%;
      min-height: var(--sm-target);
      padding: var(--sm-space-3);
      border: 1px solid var(--sm-border);
      border-radius: var(--sm-radius-control);
      background: var(--sm-surface);
      color: var(--sm-text);
      font: inherit;
    }

    @media (min-width: 48rem) {
      .details-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
  `,
})
export class AdminCategoryDetails {
  private readonly auth = inject(AuthService);
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);

  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });

  private readonly dialog = viewChild(ConfirmationDialog);

  private read?: Subscription;
  private write?: Subscription;
  private loadedSession?: AuthState;
  private confirmation?: Confirmation;

  protected readonly state = signal<State>({
    kind: 'unavailable',
  });

  protected readonly pending = signal(false);
  protected readonly notice = signal('');
  protected readonly dialogTitle = signal('Confirm category action');
  protected readonly dialogDescription = signal(
    'Confirm the selected category operation.',
  );

  protected readonly dialogVariant =
    signal<'normal' | 'destructive'>('normal');

  protected name = '';
  protected slug = '';

  constructor() {
    effect(() => {
      this.auth.state?.();
      this.params();

      untracked(() => {
        this.clear();
        this.load();
      });
    });
  }

  protected creating(): boolean {
    return this.route.snapshot.routeConfig?.path === 'categories/new';
  }

  private current(session: AuthState, id: string | null): boolean {
    const now = this.auth.currentState();

    return now === session &&
      now.status === 'authenticated' &&
      now.user.role === ROLES.administrator &&
      this.params().get('id') === id;
  }

  private clear(): void {
    this.read?.unsubscribe();
    this.write?.unsubscribe();
    this.dialog()?.close();
    this.loadedSession = undefined;
    this.confirmation = undefined;
    this.name = '';
    this.slug = '';
    this.pending.set(false);
    this.notice.set('');
    this.state.set({ kind: 'unavailable' });
  }

  protected load(): void {
    if (this.pending()) return;

    this.clear();

    const session = this.auth.currentState();
    const id = this.params().get('id');

    if (!this.current(session, id)) return;

    if (this.creating() && id === null) {
      this.loadedSession = session;
      this.state.set({ kind: 'create' });
      return;
    }

    if (!validCategoryId(id)) return;

    this.readCategory(session, id);
  }

  private readCategory(session: AuthState, id: string): void {
    this.read?.unsubscribe();
    this.loadedSession = undefined;

    if (!this.current(session, id)) {
      this.clear();
      return;
    }

    this.state.set({ kind: 'loading' });

    this.read = this.injector.get(AdminCategoriesService)
      .getCategoryById(id)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: category => {
          if (!this.current(session, id)) {
            this.clear();
            return;
          }

          this.loadedSession = session;
          this.name = category.name;
          this.slug = category.slug;

          this.state.set({ kind: 'ready', category });
        },
        error: error => {
          if (!this.current(session, id)) {
            this.clear();
            return;
          }

          this.state.set({
            kind: 'error',
            error: normalizeHttpError(error),
            mutation: false,
          });
        },
      });
  }

  protected canCreate(): boolean {
    const session = this.auth.currentState();

    return this.creating() &&
      this.state().kind === 'create' &&
      session === this.loadedSession &&
      this.current(session, null) &&
      !this.pending() &&
      validCategoryName(this.name) &&
      validCategorySlug(this.slug);
  }

  protected eligible(category: AdminCategory): boolean {
    const session = this.auth.currentState();
    const id = this.params().get('id');

    return !!id &&
      session === this.loadedSession &&
      this.current(session, id) &&
      category.categoryId.toLowerCase() === id.toLowerCase() &&
      validCategoryVersion(category.version) &&
      !this.pending();
  }

  protected canUpdate(category: AdminCategory): boolean {
    return this.eligible(category) &&
      validCategoryName(this.name) &&
      this.name.trim() !== category.name;
  }

  protected open(action: Action): void {
    const s = this.state();
    const session = this.auth.currentState();
    const routeId = this.params().get('id');
    const dialog = this.dialog();

    if (!dialog || this.confirmation || this.pending()) return;

    if (action === 'create') {
      if (!this.canCreate()) return;
      createCategoryRequest(this.name, this.slug);
    } else {
      if (s.kind !== 'ready' || !this.eligible(s.category)) return;

      if (action === 'update') {
        if (!this.canUpdate(s.category)) return;
        updateCategoryRequest(s.category, this.name);
      } else {
        if (
          action === 'activate' &&
          s.category.safetyRuleCode !== null
        ) return;

        const active = action === 'activate';

        if (s.category.isActive === active) return;

        categoryStatusRequest(s.category, active);
      }
    }

    this.confirmation = {
      action,
      session,
      routeId,
      category: s.kind === 'ready' ? s.category : undefined,
      name: this.name.trim(),
      slug: this.slug,
    };

    const titles: Record<Action, string> = {
      create: 'Create inactive category?',
      update: 'Save category name?',
      activate: 'Request category activation?',
      deactivate: 'Request category deactivation?',
    };

    this.dialogTitle.set(titles[action]);

    this.dialogDescription.set(
      action === 'create'
        ? 'The new category will be inactive. Its slug cannot be edited later.'
        : action === 'activate'
          ? 'The backend will verify approved slug and safety eligibility.'
          : action === 'deactivate'
            ? 'The backend will verify whether any provider listings reference this category.'
            : 'Save the new name using the current category version.',
    );

    this.dialogVariant.set(
      action === 'deactivate' ? 'destructive' : 'normal',
    );

    dialog.open();
  }

  protected cancel(): void {
    if (!this.pending()) this.confirmation = undefined;
  }

  protected confirm(): void {
    const c = this.confirmation;
    const s = this.state();

    if (!c || this.pending()) return;

    if (
      !this.current(c.session, c.routeId) ||
      c.session !== this.loadedSession ||
      (c.action === 'create' && s.kind !== 'create') ||
      (c.action !== 'create' &&
        (s.kind !== 'ready' ||
         s.category !== c.category ||
         !this.eligible(s.category)))
    ) {
      this.clear();
      return;
    }

    this.confirmation = undefined;
    this.pending.set(true);
    this.notice.set('');

    const service = this.injector.get(AdminCategoriesService);
    let request: Observable<AdminCategory>;

    switch (c.action) {
      case 'create':
        request = service.createCategory(c.name, c.slug);
        break;

      case 'update':
        request = service.updateCategory(c.category!, c.name);
        break;

      default:
        request = service.setCategoryStatus(
          c.category!, c.action === 'activate',
        );
    }

    this.write = request
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: category => {
          if (!this.current(c.session, c.routeId)) {
            this.clear();
            return;
          }

          this.dialog()?.close();
          this.pending.set(false);
          this.name = '';
          this.slug = '';
          this.loadedSession = undefined;

          if (c.action === 'create') {
            this.state.set({ kind: 'created', category });
            this.notice.set('Inactive category created successfully.');
            return;
          }

          this.notice.set('Category changes saved successfully.');

          // Retrieve authoritative details and concurrency version.
          this.readCategory(c.session, c.routeId!);
        },
        error: error => {
          if (!this.current(c.session, c.routeId)) {
            this.clear();
            return;
          }

          this.dialog()?.close();
          this.pending.set(false);
          this.loadedSession = undefined;
          this.name = '';
          this.slug = '';

          // Never replay a mutation automatically.
          this.state.set({
            kind: 'error',
            error: normalizeHttpError(error),
            mutation: true,
          });
        },
      });
  }
}