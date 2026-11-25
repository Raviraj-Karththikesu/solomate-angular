import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Subscription } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { ROLES } from '../../../core/models/auth.models';
import { normalizeHttpError, type CommonHttpError } from '../../../core/services/http-error';
import { Button } from '../../../shared/directives/button';
import { EmptyState } from '../../../shared/components/empty-state/empty-state';
import { ErrorState } from '../../../shared/components/error-state/error-state';
import { LoadingIndicator } from '../../../shared/components/loading-indicator/loading-indicator';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { AUDIT_ACTIONS, AUDIT_TARGETS, AUDIT_SORT_FIELDS, DEFAULT_AUDIT_QUERY, validateAuditQuery, type AuditAction, type AuditTarget, type AuditSortField, type AuditSortDirection, type AdminAuditQuery, type AdminAuditPage } from './admin-audit.models';
import { AdminAuditService } from './admin-audit.service';

type State = { status: 'unavailable' } | { status: 'loading' } | { status: 'success'; page: AdminAuditPage } | { status: 'error'; error: CommonHttpError };
function defaults() {
  return { actorUserId: '', targetId: '', action: '' as AuditAction | '', targetType: '' as AuditTarget | '', fromUtc: '', toUtc: '', sortBy: 'CreatedAt' as AuditSortField, sortDirection: 'desc' as AuditSortDirection };
}
@Component({
  selector: 'sm-admin-audit',
  imports: [DatePipe, FormsModule, Button, EmptyState, ErrorState, LoadingIndicator, Pagination],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-audit.html',
  styleUrl: './admin-audit.scss',
})
export class AdminAudit {
  private readonly auth = inject(AuthService);
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);
  private request?: Subscription;
  protected readonly state = signal<State>({ status: 'unavailable' });
  protected readonly query = signal<AdminAuditQuery>({...DEFAULT_AUDIT_QUERY});
  protected readonly validation = signal('');
  protected readonly actions = AUDIT_ACTIONS;
  protected readonly targets = AUDIT_TARGETS;
  protected readonly sortFields = AUDIT_SORT_FIELDS;
  protected filters = defaults();
  constructor() {
    effect(() => {
      this.auth.state?.();
      untracked(() => this.resetFilters());
    });
  }
  protected resetFilters(): void {
    this.filters = defaults();
    this.validation.set('');
    this.query.set({...DEFAULT_AUDIT_QUERY});
    this.load();
  }
  protected applyFilters(): void {
    const f = this.filters;
    const q: AdminAuditQuery = {
      ...this.query(), page: 1,
      actorUserId: f.actorUserId.trim() || undefined,
      targetId: f.targetId.trim() || undefined,
      action: f.action || undefined,
      targetType: f.targetType || undefined,
      fromUtc: f.fromUtc.trim() || undefined,
      toUtc: f.toUtc.trim() || undefined,
      sortBy: f.sortBy, sortDirection: f.sortDirection,
    };
    try { validateAuditQuery(q); } catch {
      this.request?.unsubscribe();
      this.validation.set('Enter valid GUIDs and UTC timestamps, and ensure the start is not later than the end.');
      this.state.set({ status: 'loading' });
      return;
    }
    this.validation.set('');
    this.query.set(q);
    this.load();
  }
  protected changePage(page: number): void {
    if (!Number.isSafeInteger(page) || page < 1 || this.validation()) return;
    const q = {...this.query(), page};
    try { validateAuditQuery(q); } catch { return; }
    this.query.set(q);
    this.load();
  }
  protected changePageSize(pageSize: number): void {
    if (![10,20,50,100].includes(pageSize) || this.validation()) return;
    this.query.update(q => ({...q, page: 1, pageSize}));
    this.load();
  }
  protected load(): void {
    this.request?.unsubscribe();
    const session = this.auth.currentState();
    if (session.status !== 'authenticated' || session.user.role !== ROLES.administrator) {
      this.state.set({ status: 'unavailable' });
      return;
    }
    if (this.validation()) return;
    this.state.set({ status: 'loading' });
    this.request = this.injector.get(AdminAuditService).getAuditEvents(this.query())
      .pipe(takeUntilDestroyed(this.destroy)).subscribe({
        next: page => {
          this.state.set(this.auth.currentState() === session ? { status: 'success', page } : { status: 'unavailable' });
        },
        error: error => {
          this.state.set(this.auth.currentState() === session ? { status: 'error', error: normalizeHttpError(error) } : { status: 'unavailable' });
        },
      });
  }
}