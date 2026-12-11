import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Observable } from 'rxjs';
import { normalizeHttpError } from '../../../core/services/http-error';
import { Button } from '../../../shared/directives/button';
import { ConfirmationDialog } from '../../../shared/components/confirmation-dialog/confirmation-dialog';
import { LISTING_ACTIONS, type AdminListing, type ListingManageStatus } from './admin-listings.models';
import { AdminListingsService } from './admin-listings.service';

type Mode = 'edit' | ListingManageStatus | null;

/** Edit, publish, unpublish, delete or restore one listing. */
@Component({
  selector: 'sm-admin-listing-manage',
  imports: [FormsModule, Button, ConfirmationDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (mode() === null) {
      <div class="actions">
        @if (listing().status !== 'Archived') {
          <button smButton="outline" type="button" (click)="open('edit')">Edit</button>
        }
        @for (target of targets(); track target) {
          <button [smButton]="target === 'Archived' ? 'danger' : 'outline'" type="button" (click)="open(target)">{{ label(target) }}</button>
        }
      </div>
    } @else if (mode() === 'edit') {
      <div class="form">
        <label>Title (required)<input name="title" maxlength="150" [(ngModel)]="form.title" [disabled]="pending()" /></label>
        <label>Type (required)<input name="listingType" maxlength="50" [(ngModel)]="form.listingType" [disabled]="pending()" /></label>
        <label>Description<textarea name="description" rows="4" maxlength="2000" [(ngModel)]="form.description" [disabled]="pending()"></textarea></label>
        <label>Location<input name="locationLabel" maxlength="200" [(ngModel)]="form.locationLabel" [disabled]="pending()" /></label>
        <div class="row">
          <label>Price from<input name="priceMin" type="number" min="0" step="0.01" [(ngModel)]="form.priceMin" [disabled]="pending()" /></label>
          <label>Price to<input name="priceMax" type="number" min="0" step="0.01" [(ngModel)]="form.priceMax" [disabled]="pending()" /></label>
          <label>Currency<input name="currencyCode" maxlength="3" placeholder="LKR" [(ngModel)]="form.currencyCode" [disabled]="pending()" /></label>
        </div>
        <div class="actions">
          <button smButton="primary" type="button" [disabled]="pending()" (click)="save()">Save changes</button>
          <button smButton="outline" type="button" [disabled]="pending()" (click)="open(null)">Cancel</button>
        </div>
      </div>
    } @else {
      <div class="form">
        <label>Reason (required, the provider sees it)
          <textarea name="manageReason" rows="3" maxlength="1000" [(ngModel)]="reason" [disabled]="pending()"></textarea>
        </label>
        <div class="actions">
          <button [smButton]="mode() === 'Archived' ? 'danger' : 'primary'" type="button" [disabled]="pending() || !reason.trim()" (click)="dialog()?.open()">{{ label(mode()) }}</button>
          <button smButton="outline" type="button" [disabled]="pending()" (click)="open(null)">Cancel</button>
        </div>
      </div>
    }
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    <sm-confirmation-dialog [title]="label(mode()) + '?'" [description]="confirmText()" confirmLabel="Confirm" cancelLabel="Cancel"
      [variant]="mode() === 'Archived' ? 'destructive' : 'normal'" [pending]="pending()" (confirm)="apply()" />`,
  styles: `:host{display:block} .form{display:grid;gap:var(--sm-space-3)} label{display:grid;gap:var(--sm-space-2)} input,textarea{box-sizing:border-box;width:100%;min-inline-size:0;padding:var(--sm-space-3);font:inherit;color:var(--sm-text);background:var(--sm-surface);border:1px solid var(--sm-border);border-radius:var(--sm-radius-control)} textarea{resize:vertical} .row{display:grid;gap:var(--sm-space-3);grid-template-columns:repeat(auto-fit,minmax(8rem,1fr))} .actions{display:flex;flex-wrap:wrap;gap:var(--sm-space-3)} .error{color:#b3261e;margin:var(--sm-space-2) 0 0}`,
})
export class AdminListingManage {
  private readonly service = inject(AdminListingsService);
  private readonly destroy = inject(DestroyRef);
  protected readonly dialog = viewChild(ConfirmationDialog);

  readonly listing = input.required<AdminListing>();
  /** What happened, once the server confirmed it. */
  readonly changed = output<string>();

  protected readonly mode = signal<Mode>(null);
  protected readonly pending = signal(false);
  protected readonly error = signal('');
  protected reason = '';
  protected form = this.blank();

  private blank() {
    return {
      title: '', listingType: '', description: '', locationLabel: '',
      priceMin: null as number | null, priceMax: null as number | null, currencyCode: '',
    };
  }

  protected targets(): readonly ListingManageStatus[] {
    return LISTING_ACTIONS[this.listing().status] ?? [];
  }

  protected label(target: Mode): string {
    switch (target) {
      case 'Published': return 'Publish listing';
      case 'Archived': return 'Delete listing';
      case 'Unpublished': return this.listing().status === 'Archived' ? 'Restore listing' : 'Unpublish listing';
      default: return 'Edit';
    }
  }

  protected confirmText(): string {
    switch (this.mode()) {
      case 'Published': return 'Travelers will see this listing in the app.';
      case 'Archived': return 'Travelers and the provider will no longer see it. You can restore it from the Deleted list.';
      case 'Unpublished': return this.listing().status === 'Archived'
        ? 'The listing comes back as unpublished.'
        : 'Travelers will no longer see it. The provider can edit it and submit it again.';
      default: return '';
    }
  }

  protected open(mode: Mode): void {
    if (this.pending()) return;
    const l = this.listing();
    this.error.set('');
    this.reason = '';
    this.form = mode !== 'edit' ? this.blank() : {
      title: l.title, listingType: l.listingType ?? '', description: l.description ?? '', locationLabel: l.locationLabel ?? '',
      priceMin: l.priceMin ?? null, priceMax: l.priceMax ?? null, currencyCode: l.currencyCode ?? '',
    };
    this.mode.set(mode);
  }

  protected save(): void {
    const f = this.form;
    if (!f.title.trim() || !f.listingType.trim()) {
      this.error.set('A title and a type are required.');
      return;
    }
    if (this.listing().status !== 'Draft' && (!f.description.trim() || !f.locationLabel.trim())) {
      this.error.set('A description and a location are required.');
      return;
    }
    if (f.priceMin != null && f.priceMax != null && f.priceMin > f.priceMax) {
      this.error.set('The first price must not be higher than the second.');
      return;
    }
    if (f.currencyCode.trim() && !/^[A-Za-z]{3}$/.test(f.currencyCode.trim())) {
      this.error.set('Use a three-letter currency such as LKR.');
      return;
    }
    this.run(this.service.updateListing(this.listing(), f), 'changes saved');
  }

  protected apply(): void {
    const target = this.mode();
    if (!target || target === 'edit' || !this.reason.trim()) return;
    const done = target === 'Published' ? 'published'
      : target === 'Archived' ? 'deleted'
      : this.listing().status === 'Archived' ? 'restored as unpublished' : 'unpublished';
    this.run(this.service.setStatus(this.listing(), target, this.reason), done);
  }

  private run(request: Observable<AdminListing>, done: string): void {
    if (this.pending()) return;
    this.pending.set(true);
    this.error.set('');
    request.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: updated => {
        this.dialog()?.close();
        this.pending.set(false);
        this.mode.set(null);
        this.changed.emit(`"${updated.title}": ${done}.`);
      },
      error: error => {
        this.dialog()?.close();
        this.pending.set(false);
        const status = normalizeHttpError(error).status;
        this.error.set(status === 409
          ? 'This is not possible right now: the listing changed since you opened it, or its business is not approved. Reload and check.'
          : status === 400 ? 'Some details are not valid. Check them and try again.'
          : 'The change could not be confirmed. Reload the list before trying again.');
      },
    });
  }
}
