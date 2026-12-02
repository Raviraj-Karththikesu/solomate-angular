import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Subscription } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { ROLES, type AuthState } from '../../../core/models/auth.models';
import { normalizeHttpError, type CommonHttpError } from '../../../core/services/http-error';
import { Button } from '../../../shared/directives/button';
import { EmptyState } from '../../../shared/components/empty-state/empty-state';
import { ErrorState } from '../../../shared/components/error-state/error-state';
import { LoadingIndicator } from '../../../shared/components/loading-indicator/loading-indicator';
import { ConfirmationDialog } from '../../../shared/components/confirmation-dialog/confirmation-dialog';
import {
  canReviewListing, createListingReview, DEFAULT_LISTING_QUERY,
  type AdminListing, type AdminListingPage, type AdminListingStatus, type ListingDecision,
} from './admin-listings.models';
import { AdminListingsService } from './admin-listings.service';

type State =
  | { kind: 'unavailable' | 'loading' }
  | { kind: 'ready'; page: AdminListingPage }
  | { kind: 'error'; error: CommonHttpError };

type Confirmation = { listing: AdminListing; decision: ListingDecision; reason: string; session: AuthState };

const LABELS: Record<ListingDecision, string> = {
  Approved: 'Approve and publish',
  ChangesRequested: 'Request changes',
  Rejected: 'Reject listing',
};

@Component({
  selector: 'sm-admin-listings',
  imports: [DatePipe, FormsModule, Button, EmptyState, ErrorState, LoadingIndicator, ConfirmationDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sm-stack">
      <header class="sm-section-header">
        <h1 class="sm-section-heading">Listing Review</h1>
        <p class="sm-secondary-text">Review listings submitted by approved service providers. Approving publishes a listing to travelers.</p>
      </header>

      <section class="sm-card filters">
        <label class="field">
          <span>Listing status</span>
          <select name="listingStatus" [ngModel]="status()" (ngModelChange)="setStatus($event)">
            <option value="PendingReview">Pending review</option>
            <option value="Published">Published</option>
            <option value="ChangesRequested">Changes requested</option>
            <option value="Rejected">Rejected</option>
            <option value="Draft">Draft</option>
          </select>
        </label>
      </section>

      @if (outcome()) { <p role="status" class="sm-card">{{ outcome() }}</p> }

      @if (state(); as s) {
        @switch (s.kind) {
          @case ('unavailable') { <sm-empty-state title="Listings unavailable" description="An authenticated administrator session is required." /> }
          @case ('loading') { <sm-loading-indicator presentation="section" text="Loading listings" /> }
          @case ('error') { <sm-error-state [error]="s.error" [retryEnabled]="s.error.status !== 401 && s.error.status !== 403" retryLabel="Reload listings" (retry)="load()" /> }
          @case ('ready') {
            @if (s.page.items.length === 0) {
              <sm-empty-state title="No listings here" description="There are no listings with this status." />
            } @else {
              <ul class="listings">
                @for (item of s.page.items; track item.listingId) {
                  <li class="sm-card item" [attr.data-listing]="item.listingId">
                    <div class="summary">
                      <h2>{{ item.title }}</h2>
                      <p class="sm-secondary-text">{{ item.businessName }} · {{ item.categoryName }}</p>
                      <p class="sm-secondary-text">{{ statusLabel(item.status) }} · updated {{ item.updatedAt | date:'dd MMM yyyy, HH:mm':'UTC' }} UTC</p>
                    </div>
                    @if (reviewable(item)) {
                      <div class="review">
                        @if (selected()?.listingId === item.listingId) {
                          <label>Review reason (required)
                            <textarea name="reason" rows="3" maxlength="1000" [(ngModel)]="reason" [disabled]="pending()"></textarea>
                          </label>
                          <div class="actions">
                            <button smButton="primary" type="button" [disabled]="pending() || !validReason()" (click)="open(item, 'Approved')">Approve and publish</button>
                            <button smButton="outline" type="button" [disabled]="pending() || !validReason()" (click)="open(item, 'ChangesRequested')">Request changes</button>
                            <button smButton="danger" type="button" [disabled]="pending() || !validReason()" (click)="open(item, 'Rejected')">Reject</button>
                            <button smButton="outline" type="button" [disabled]="pending()" (click)="select(null)">Cancel</button>
                          </div>
                        } @else {
                          <button smButton="outline" type="button" (click)="select(item)">Review</button>
                        }
                      </div>
                    }
                  </li>
                }
              </ul>
              <p class="sm-secondary-text">Showing {{ s.page.items.length }} of {{ s.page.totalCount }} listings.</p>
            }
          }
        }
      }

      <sm-confirmation-dialog [title]="dialogTitle()" description="Confirm the review decision and the reason you entered." confirmLabel="Confirm" cancelLabel="Cancel"
        [variant]="destructive() ? 'destructive' : 'normal'" [pending]="pending()" (confirm)="confirm()" (cancel)="cancel()" />
    </section>`,
  styles: `:host{display:block;min-inline-size:0} .listings{list-style:none;margin:0;padding:0;display:grid;gap:var(--sm-space-4)} .item{display:grid;gap:var(--sm-space-3)} h2{margin:0;font-size:1.1rem} p{margin:0} label{display:grid;gap:var(--sm-space-2)} textarea{box-sizing:border-box;width:100%;padding:var(--sm-space-3);font:inherit;color:var(--sm-text);background:var(--sm-surface);border:1px solid var(--sm-border);border-radius:var(--sm-radius-control);resize:vertical} .actions{display:flex;flex-wrap:wrap;gap:var(--sm-space-3);margin-top:var(--sm-space-3)} .field{display:grid;gap:var(--sm-space-2);max-inline-size:20rem}`,
})
export class AdminListings {
  private readonly auth = inject(AuthService);
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);
  private readonly dialog = viewChild(ConfirmationDialog);
  private read?: Subscription;
  private write?: Subscription;
  private confirmation?: Confirmation;

  protected readonly state = signal<State>({ kind: 'unavailable' });
  protected readonly status = signal<AdminListingStatus>(DEFAULT_LISTING_QUERY.status ?? 'PendingReview');
  protected readonly selected = signal<AdminListing | null>(null);
  protected readonly pending = signal(false);
  protected readonly outcome = signal('');
  protected readonly dialogTitle = signal('Confirm listing review');
  protected readonly destructive = signal(false);
  protected reason = '';

  constructor() {
    effect(() => {
      this.auth.state?.();
      this.status();
      untracked(() => this.load());
    });
  }

  private isAdmin(session: AuthState): boolean {
    return session.status === 'authenticated' && session.user.role === ROLES.administrator;
  }

  protected load(): void {
    if (this.pending()) return;
    this.read?.unsubscribe();
    this.selected.set(null);
    this.reason = '';
    const session = this.auth.currentState();
    if (!this.isAdmin(session)) { this.state.set({ kind: 'unavailable' }); return; }

    this.state.set({ kind: 'loading' });
    this.read = this.injector.get(AdminListingsService)
      .getListings({ ...DEFAULT_LISTING_QUERY, status: this.status() })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: page => { if (this.auth.currentState() === session) this.state.set({ kind: 'ready', page }); },
        error: error => { if (this.auth.currentState() === session) this.state.set({ kind: 'error', error: normalizeHttpError(error) }); },
      });
  }

  protected setStatus(value: AdminListingStatus): void {
    if (!this.pending()) this.status.set(value);
  }

  protected statusLabel(value: string): string {
    return value === 'PendingReview' ? 'Pending review' : value === 'ChangesRequested' ? 'Changes requested' : value;
  }

  protected reviewable(item: AdminListing): boolean {
    return canReviewListing(item);
  }

  protected validReason(): boolean {
    return !!this.reason.trim() && this.reason.length <= 1000;
  }

  protected select(item: AdminListing | null): void {
    if (this.pending()) return;
    this.selected.set(item);
    this.reason = '';
    this.outcome.set('');
  }

  protected open(listing: AdminListing, decision: ListingDecision): void {
    const dialog = this.dialog();
    if (!dialog || this.confirmation || this.pending() || !this.validReason()) return;
    const body = createListingReview(listing, decision, this.reason);
    this.confirmation = { listing, decision, reason: body.reason, session: this.auth.currentState() };
    this.dialogTitle.set(`${LABELS[decision]}?`);
    this.destructive.set(decision === 'Rejected');
    dialog.open();
  }

  protected cancel(): void {
    if (!this.pending()) this.confirmation = undefined;
  }

  protected confirm(): void {
    const c = this.confirmation;
    if (!c || this.pending()) return;
    if (this.auth.currentState() !== c.session || !this.isAdmin(c.session)) { this.confirmation = undefined; this.load(); return; }

    this.confirmation = undefined;
    this.pending.set(true);
    this.outcome.set('');
    this.write = this.injector.get(AdminListingsService)
      .reviewListing(c.listing, c.decision, c.reason)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: updated => {
          this.dialog()?.close();
          this.pending.set(false);
          this.outcome.set(`"${updated.title}": ${c.decision === 'Approved' ? 'approved and published' : c.decision === 'Rejected' ? 'rejected' : 'sent back for changes'}.`);
          this.load();
        },
        error: error => {
          this.dialog()?.close();
          this.pending.set(false);
          this.outcome.set('The review could not be confirmed. The list was reloaded; check it before deciding again.');
          void normalizeHttpError(error);
          this.load();
        },
      });
  }
}
