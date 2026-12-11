import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, Injector, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import type { Subscription } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { ROLES, type AuthState } from '../../../core/models/auth.models';
import { normalizeHttpError, type CommonHttpError } from '../../../core/services/http-error';
import { Button } from '../../../shared/directives/button';
import { EmptyState } from '../../../shared/components/empty-state/empty-state';
import { ErrorState } from '../../../shared/components/error-state/error-state';
import { LoadingIndicator } from '../../../shared/components/loading-indicator/loading-indicator';
import { ConfirmationDialog } from '../../../shared/components/confirmation-dialog/confirmation-dialog';
import { canReviewProvider, validProviderId, createProviderReview, type AdminProvider, type ProviderDecision } from './admin-providers.models';
import { AdminProvidersService } from './admin-providers.service';
import { AdminProviderManage } from './admin-provider-manage';
import { AdminProviderDocuments } from './admin-provider-documents';
type State = { kind: 'unavailable' | 'loading' } | { kind: 'ready'; provider: AdminProvider } | { kind: 'error'; error: CommonHttpError; mutation: boolean };
type Confirmation = { provider: AdminProvider; decision: ProviderDecision; reason: string; session: AuthState; id: string };
@Component({
  selector: 'sm-admin-provider-details',
  imports: [DatePipe, FormsModule, RouterLink, Button, EmptyState, ErrorState, LoadingIndicator, ConfirmationDialog, AdminProviderDocuments, AdminProviderManage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sm-stack">
      <header class="sm-section-header"><a routerLink="/admin/providers">Back to Service Provider Management</a><h1 class="sm-section-heading">Provider Details</h1></header>
      @if (state(); as s) {
        @switch (s.kind) {
          @case ('unavailable') { <sm-empty-state title="Provider details unavailable" description="A valid provider identifier and administrator session are required." /> }
          @case ('loading') { <sm-loading-indicator presentation="section" text="Loading provider details" /> }
          @case ('error') {
            <section class="sm-card">
              @if (s.mutation) { <h2>Review outcome could not be confirmed</h2><p>Reload current details before another decision. The previous request may have completed.</p> }
              <sm-error-state [error]="s.error" [retryEnabled]="s.error.status !== 401 && s.error.status !== 403 && s.error.status !== 404" retryLabel="Reload provider details" (retry)="load()" />
            </section>
          }
          @case ('ready') {
            <section class="sm-card"><h2>{{ s.provider.businessName }}</h2><dl><div><dt>Provider ID</dt><dd>{{ s.provider.providerId }}</dd></div><div><dt>Status</dt><dd>{{ statusLabel(s.provider.status) }}</dd></div><div><dt>Last updated (UTC)</dt><dd>{{ s.provider.updatedAt | date:'dd MMM yyyy, HH:mm':'UTC' }}</dd></div></dl></section>
            <sm-admin-provider-documents [providerId]="s.provider.providerId" />
            @if (outcome()) { <p role="status" class="sm-card">{{ outcome() }}</p> }
            @if (eligible(s.provider) || pending()) {
              <section class="sm-card sm-stack"><h2>Provider review</h2><p class="sm-secondary-text">Approve this provider, request changes, or reject it. Approved providers can create and submit listings.</p>
                <label>Review reason (required)<textarea name="reason" rows="4" maxlength="1000" [(ngModel)]="reason" [disabled]="pending()" aria-describedby="provider-reason-limit"></textarea></label>
                <p id="provider-reason-limit">{{ reason.length }} / 1000 characters</p>
                <div class="actions"><button smButton="primary" type="button" [disabled]="pending() || !validReason()" (click)="open('Approved')">Approve provider</button><button smButton="outline" type="button" [disabled]="pending() || !validReason()" (click)="open('ChangesRequested')">Request changes</button><button smButton="danger" type="button" [disabled]="pending() || !validReason()" (click)="open('Rejected')">Reject provider</button></div>
              </section>
            }
          }
        }
      }
      <sm-confirmation-dialog [title]="dialogTitle()" description="Confirm the selected review decision and the supplied reason." confirmLabel="Confirm review" cancelLabel="Cancel" [variant]="destructive()?'destructive':'normal'" [pending]="pending()" (confirm)="confirm()" (cancel)="cancel()" />
      @if (state(); as s) {
        @if (s.kind === 'ready' && !pending()) { <sm-admin-provider-manage [provider]="s.provider" (changed)="managed($event)" /> }
      }
    </section>`,
  styles: `:host{display:block;min-inline-size:0} dl{display:grid;gap:var(--sm-space-4);grid-template-columns:minmax(0,1fr)} dd{margin:0;overflow-wrap:anywhere} dt{color:var(--sm-text-secondary)} label{display:grid;gap:var(--sm-space-2)} textarea{box-sizing:border-box;width:100%;padding:var(--sm-space-3);font:inherit;color:var(--sm-text);background:var(--sm-surface);border:1px solid var(--sm-border);border-radius:var(--sm-radius-control);resize:vertical} .actions{display:flex;flex-wrap:wrap;gap:var(--sm-space-3)} @media(min-width:48rem){dl{grid-template-columns:repeat(2,minmax(0,1fr))}}`,
})
export class AdminProviderDetails {
  private readonly auth=inject(AuthService);
  private readonly route=inject(ActivatedRoute);
  private readonly injector=inject(Injector);
  private readonly destroy=inject(DestroyRef);
  private readonly params=toSignal(this.route.paramMap,{initialValue:this.route.snapshot.paramMap});
  private readonly dialog=viewChild(ConfirmationDialog);
  private read?: Subscription;
  private write?: Subscription;
  private loadedSession?: AuthState;
  private confirmation?: Confirmation;
  protected readonly state=signal<State>({kind:'unavailable'});
  protected readonly pending=signal(false);
  protected readonly outcome=signal('');
  protected readonly dialogTitle=signal('Confirm provider review');
  protected readonly destructive=signal(true);
  protected reason='';
  constructor(){effect(()=>{this.auth.state?.();this.params();untracked(()=>{this.clear();this.load();});});}
  private clear(){this.read?.unsubscribe();this.write?.unsubscribe();this.dialog()?.close();this.confirmation=undefined;this.loadedSession=undefined;this.reason='';this.pending.set(false);this.outcome.set('');this.state.set({kind:'unavailable'});}
  private current(session:AuthState,id:string):boolean {const now=this.auth.currentState();return now===session && now.status==='authenticated' && now.user.role===ROLES.administrator && this.params().get('id')===id;}
  protected load(){if(this.pending())return;this.clear();const session=this.auth.currentState();const id=this.params().get('id');if(session.status!=='authenticated'||session.user.role!==ROLES.administrator||!validProviderId(id))return;
    this.state.set({kind:'loading'});
    this.read=this.injector.get(AdminProvidersService).getProviderById(id).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:provider=>{if(!this.current(session,id)){this.clear();return;}this.loadedSession=session;this.state.set({kind:'ready',provider});},error:error=>{if(!this.current(session,id)){this.clear();return;}this.state.set({kind:'error',error:normalizeHttpError(error),mutation:false});}});
  }
  protected statusLabel(status:string){return status==='PendingReview'?'Pending review':status==='ChangesRequested'?'Changes requested':status;}
  protected managed(provider:AdminProvider){this.state.set({kind:'ready',provider});this.outcome.set('Provider status is now '+this.statusLabel(provider.status)+'.');}
  protected eligible(provider:AdminProvider){const session=this.auth.currentState();const id=this.params().get('id');return !!id && session===this.loadedSession && this.current(session,id) && provider.providerId.toLowerCase()===id.toLowerCase() && !this.pending() && canReviewProvider(provider);}
  protected validReason(){return !!this.reason.trim() && this.reason.length<=1000;}
  protected open(decision:ProviderDecision){const s=this.state();const id=this.params().get('id');const session=this.auth.currentState();const dialog=this.dialog();if(s.kind!=='ready'||!id||!dialog||this.confirmation||!this.eligible(s.provider)||!this.validReason())return;
    const body=createProviderReview(s.provider,decision,this.reason);this.confirmation={provider:s.provider,decision,reason:body.reason,session,id};this.destructive.set(decision==='Rejected');this.dialogTitle.set(decision==='Rejected'?'Reject provider?':decision==='Approved'?'Approve provider?':'Request provider changes?');dialog.open();}
  protected cancel(){if(!this.pending())this.confirmation=undefined;}
  protected confirm(){const c=this.confirmation;const s=this.state();if(!c||this.pending())return;if(s.kind!=='ready'||s.provider!==c.provider||!this.current(c.session,c.id)||!this.eligible(c.provider)){this.clear();return;}
    this.confirmation=undefined;this.pending.set(true);this.outcome.set('');
    this.write=this.injector.get(AdminProvidersService).reviewProvider(c.provider,c.decision,c.reason).pipe(takeUntilDestroyed(this.destroy)).subscribe({next:provider=>{if(!this.current(c.session,c.id)){this.clear();return;}this.dialog()?.close();this.pending.set(false);this.reason='';this.state.set({kind:'ready',provider});this.outcome.set('Provider review recorded successfully.');},error:error=>{if(!this.current(c.session,c.id)){this.clear();return;}this.dialog()?.close();this.pending.set(false);this.reason='';this.loadedSession=undefined;this.state.set({kind:'error',error:normalizeHttpError(error),mutation:true});}});
  }
}