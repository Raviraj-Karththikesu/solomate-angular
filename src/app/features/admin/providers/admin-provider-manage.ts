import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { normalizeHttpError } from '../../../core/services/http-error';
import { Button } from '../../../shared/directives/button';
import { ConfirmationDialog } from '../../../shared/components/confirmation-dialog/confirmation-dialog';
import { PROVIDER_ACTIONS, type AdminProvider, type ProviderManageStatus } from './admin-providers.models';
import { AdminProvidersService } from './admin-providers.service';

/** Suspend, reinstate or reopen a business after its first review. */
@Component({
  selector: 'sm-admin-provider-manage',
  imports: [FormsModule, RouterLink, Button, ConfirmationDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (targets().length || provider().ownerUserId) {
      <section class="sm-card sm-stack">
        <h2>Manage provider</h2>
        @if (provider().ownerIsActive === false) {
          <p role="status">The owner's account is deactivated, so travelers cannot see this business.</p>
        }
        @if (provider().ownerUserId; as owner) {
          <p><a [routerLink]="['/admin/users', owner]">Open the owner's account</a> to deactivate or activate their sign-in.</p>
        }
        @if (targets().length) {
          <label>Reason (required, the provider sees it)
            <textarea name="manageReason" rows="3" maxlength="900" [(ngModel)]="reason" [disabled]="pending()"></textarea>
          </label>
          <div class="actions">
            @for (target of targets(); track target) {
              <button [smButton]="target === 'Suspended' ? 'danger' : target === 'Approved' ? 'primary' : 'outline'" type="button"
                [disabled]="pending() || !reason.trim()" (click)="open(target)">{{ label(target) }}</button>
            }
          </div>
        }
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      </section>
    }
    @if (targets().length) {
    <sm-confirmation-dialog [title]="label(target()) + '?'" [description]="confirmText()" confirmLabel="Confirm" cancelLabel="Cancel"
      [variant]="target() === 'Suspended' ? 'destructive' : 'normal'" [pending]="pending()" (confirm)="apply()" />
    }`,
  styles: `:host{display:block} p{margin:0} label{display:grid;gap:var(--sm-space-2)} textarea{box-sizing:border-box;width:100%;padding:var(--sm-space-3);font:inherit;color:var(--sm-text);background:var(--sm-surface);border:1px solid var(--sm-border);border-radius:var(--sm-radius-control);resize:vertical} .actions{display:flex;flex-wrap:wrap;gap:var(--sm-space-3)} .error{color:#b3261e}`,
})
export class AdminProviderManage {
  private readonly service = inject(AdminProvidersService);
  private readonly destroy = inject(DestroyRef);
  private readonly dialog = viewChild(ConfirmationDialog);

  readonly provider = input.required<AdminProvider>();
  readonly changed = output<AdminProvider>();

  protected readonly target = signal<ProviderManageStatus | null>(null);
  protected readonly pending = signal(false);
  protected readonly error = signal('');
  protected reason = '';

  protected targets(): readonly ProviderManageStatus[] {
    return PROVIDER_ACTIONS[this.provider().status] ?? [];
  }

  protected label(target: ProviderManageStatus | null): string {
    switch (target) {
      case 'Suspended': return 'Suspend provider';
      case 'Approved': return this.provider().status === 'Suspended' ? 'Reinstate provider' : 'Approve this provider';
      case 'ChangesRequested': return 'Let provider edit and resubmit';
      default: return 'Confirm';
    }
  }

  protected confirmText(): string {
    switch (this.target()) {
      case 'Suspended': return 'Travelers will no longer see any listing of this business until you reinstate it.';
      case 'Approved': return 'The business can create listings, and its published listings are visible to travelers.';
      default: return 'The provider can correct their business details and submit them again.';
    }
  }

  protected open(target: ProviderManageStatus): void {
    if (this.pending() || !this.reason.trim()) return;
    this.error.set('');
    this.target.set(target);
    this.dialog()?.open();
  }

  protected apply(): void {
    const target = this.target();
    if (!target || this.pending() || !this.reason.trim()) return;
    this.pending.set(true);
    this.service.setStatus(this.provider(), target, this.reason).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: provider => {
        this.dialog()?.close();
        this.pending.set(false);
        this.reason = '';
        this.changed.emit(provider);
      },
      error: error => {
        this.dialog()?.close();
        this.pending.set(false);
        this.error.set(normalizeHttpError(error).status === 409
          ? 'This provider changed since you opened the page. Reload it and try again.'
          : 'The change could not be confirmed. Reload the page before trying again.');
      },
    });
  }
}
