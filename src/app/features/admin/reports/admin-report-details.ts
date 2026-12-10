import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, DestroyRef,
  Injector, effect, inject, signal, untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  takeUntilDestroyed, toSignal,
} from '@angular/core/rxjs-interop';
import { map, type Subscription } from 'rxjs';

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
  validReportId,
  createStartReview,
  createReportDecision,
  type AdminReport,
  type ReportDecision,
} from './admin-reports.models';

import { AdminReportsService } from './admin-reports.service';

type Action = 'StartReview' | ReportDecision;

type State =
  | { kind: 'unavailable' }
  | { kind: 'loading' }
  | { kind: 'ready'; report: AdminReport }
  | {
      kind: 'error';
      error: CommonHttpError;
      mutation: boolean;
    };

interface Confirmation {
  readonly report: AdminReport;
  readonly action: Action;
  readonly reason: string;
  readonly session: AuthState;
  readonly id: string;
}

@Component({
  selector: 'sm-admin-report-details',
  imports: [
    DatePipe, FormsModule, RouterLink, Button,
    EmptyState, ErrorState, LoadingIndicator,
    StatusBadge, ConfirmationDialog,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sm-stack">
      <header class="sm-section-header">
        <a routerLink="/admin/reports">
          Back to Report Management
        </a>
        <h1 class="sm-section-heading">Report Details</h1>
        <p class="sm-secondary-text">
          Review permitted evidence and authorized case actions.
        </p>
      </header>

      @if (outcome()) {
        <p class="sm-card" role="status">{{ outcome() }}</p>
      }

      @if (state(); as s) {
        @switch (s.kind) {
          @case ('unavailable') {
            <sm-empty-state
              title="Report details unavailable"
              description="A valid report identifier and administrator session are required."
            />
          }

          @case ('loading') {
            <sm-loading-indicator
              presentation="section"
              text="Loading report details"
            />
          }

          @case ('error') {
            <section class="sm-card sm-stack">
              @if (s.mutation) {
                <h2>Report outcome could not be confirmed</h2>
                <p>
                  The request may have completed.
                  Reload current details before another decision.
                </p>
              }

              <sm-error-state
                [error]="s.error"
                [retryEnabled]="
                  s.error.status !== 401 &&
                  s.error.status !== 403 &&
                  s.error.status !== 404
                "
                retryLabel="Reload report details"
                (retry)="load()"
              />
            </section>
          }

          @case ('ready') {
            <section class="sm-card sm-stack">
              <h2>Case information</h2>

              <sm-status-badge
                [text]="s.report.caseStatus"
                [variant]="
                  s.report.caseStatus === 'Resolved'
                    ? 'success'
                    : s.report.caseStatus === 'Reviewing'
                      ? 'warning'
                      : 'neutral'
                "
              />

              <dl class="details-grid">
                <div>
                  <dt>Report ID</dt>
                  <dd>{{ s.report.reportId }}</dd>
                </div>
                <div>
                  <dt>Origin</dt>
                  <dd>{{ s.report.origin }}</dd>
                </div>
                <div>
                  <dt>Category</dt>
                  <dd>{{ s.report.category }}</dd>
                </div>
                <div>
                  <dt>Created (UTC)</dt>
                  <dd>
                    {{ s.report.createdAt |
                       date:'dd MMM yyyy, HH:mm':'UTC' }}
                  </dd>
                </div>
                @if (s.report.reportedUserId) {
                  <div>
                    <dt>Reported traveler</dt>
                    <dd>
                      <a [routerLink]="['/admin/users', s.report.reportedUserId]">
                        {{ s.report.reportedUserName ?? 'Open account' }}
                      </a>
                      <span class="sm-secondary-text"> — open the account to suspend it if needed</span>
                    </dd>
                  </div>
                }
                @if (s.report.reporterUserId) {
                  <div>
                    <dt>Reported by</dt>
                    <dd>
                      <a [routerLink]="['/admin/users', s.report.reporterUserId]">
                        {{ s.report.reporterName ?? 'Open account' }}
                      </a>
                    </dd>
                  </div>
                }
                @if (s.report.messageId) {
                  <div>
                    <dt>Reported message reference</dt>
                    <dd>{{ s.report.messageId }}</dd>
                  </div>
                }
              </dl>
            </section>

            <section class="sm-card sm-stack evidence">
              <h2>What the traveler wrote</h2>

              @if (!s.report.permittedEvidenceSummary && !s.report.evidence.length) {
                <p class="sm-secondary-text">The reporter did not add a description.</p>
              }

              @if (s.report.permittedEvidenceSummary) {
                <p class="evidence-text">
                  {{ s.report.permittedEvidenceSummary }}
                </p>
              }

              @for (item of s.report.evidence;
                    track item.evidenceId) {
                <article class="evidence-item">
                  <h3>{{ item.evidenceType }}</h3>
                  <p class="sm-secondary-text">
                    Reference: {{ item.evidenceId }}
                  </p>
                  <p class="evidence-text">
                    {{ item.permittedSummary ||
                       'No permitted summary available.' }}
                  </p>
                </article>
              } @empty {
                <p>No evidence records available.</p>
              }
            </section>

            @if (s.report.caseStatus === 'Open' &&
                 (eligible(s.report) || pending())) {
              <section class="sm-card sm-stack">
                <h2>Start case review</h2>
                <p>
                  Move this open report to Reviewing.
                </p>
                <div>
                  <button smButton="primary" type="button"
                    [disabled]="pending()"
                    (click)="open('StartReview')">
                    Start review
                  </button>
                </div>
              </section>
            }

            @if (s.report.caseStatus === 'Reviewing' &&
                 (eligible(s.report) || pending())) {
              <section class="sm-card sm-stack">
                <h2>Report decision</h2>
                <label class="reason-field">
                  Decision reason (required)
                  <textarea name="reason"
                    rows="4" maxlength="1000" required
                    [(ngModel)]="reason"
                    [disabled]="pending()"
                    aria-describedby="report-reason-limit">
                  </textarea>
                </label>
                <p id="report-reason-limit">
                  {{ reason.length }} / 1000 characters
                </p>
                <div class="actions">
                  <button smButton="primary" type="button"
                    [disabled]="pending() || !validReason()"
                    (click)="open('Resolved')">
                    Resolve report
                  </button>
                  <button smButton="outline" type="button"
                    [disabled]="pending() || !validReason()"
                    (click)="open('Dismissed')">
                    Dismiss report
                  </button>
                </div>
              </section>
            }
          }
        }
      }

      <sm-confirmation-dialog
        [title]="dialogTitle()"
        description="Confirm the selected report action. Final decisions cannot be reopened through this interface."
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
    :host {
      display: block;
      min-inline-size: 0;
    }
    .details-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--sm-space-4);
    }
    dt {
      color: var(--sm-text-secondary);
    }
    dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .evidence-item {
      border-block-start: 1px solid var(--sm-border);
      padding-block-start: var(--sm-space-3);
      overflow-wrap: anywhere;
    }
    .evidence-text {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .reason-field {
      display: grid;
      gap: var(--sm-space-2);
    }
    textarea {
      box-sizing: border-box;
      width: 100%;
      min-block-size: 7rem;
      padding: var(--sm-space-3);
      font: inherit;
      color: var(--sm-text);
      background: var(--sm-surface);
      border: 1px solid var(--sm-border);
      border-radius: var(--sm-radius-control);
      resize: vertical;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--sm-space-3);
    }
    @media (min-width: 48rem) {
      .details-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
  `,
})
export class AdminReportDetails {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);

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
  protected readonly outcome = signal('');
  protected readonly dialogTitle = signal('Confirm report action');
  protected readonly dialogVariant =
    signal<'normal' | 'destructive'>('normal');

  protected reason = '';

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

  private clear(): void {
    this.read?.unsubscribe();
    this.write?.unsubscribe();
    this.dialog()?.close();
    this.confirmation = undefined;
    this.loadedSession = undefined;
    this.reason = '';
    this.pending.set(false);
    this.outcome.set('');
    this.state.set({ kind: 'unavailable' });
  }

  private current(session: AuthState, id: string): boolean {
    const now = this.auth.currentState();

    return now === session &&
      now.status === 'authenticated' &&
      now.user.role === ROLES.administrator &&
      this.params().get('id') === id;
  }

  protected load(): void {
    if (this.pending()) return;

    this.clear();
    const session = this.auth.currentState();
    const id = this.params().get('id');

    if (
      session.status !== 'authenticated' ||
      session.user.role !== ROLES.administrator ||
      !validReportId(id)
    ) return;

    this.readReport(session, id);
  }

  private readReport(session: AuthState, id: string): void {
    this.read?.unsubscribe();
    this.loadedSession = undefined;

    if (!this.current(session, id)) {
      this.clear();
      return;
    }

    this.state.set({ kind: 'loading' });

    this.read = this.injector.get(AdminReportsService)
      .getReportById(id)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: report => {
          if (!this.current(session, id)) {
            this.clear();
            return;
          }

          this.loadedSession = session;
          this.state.set({ kind: 'ready', report });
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

  protected eligible(report: AdminReport): boolean {
    const session = this.auth.currentState();
    const id = this.params().get('id');

    return !!id &&
      session === this.loadedSession &&
      this.current(session, id) &&
      report.reportId.toLowerCase() === id.toLowerCase() &&
      !this.pending() &&
      ['Open', 'Reviewing'].includes(report.caseStatus);
  }

  protected validReason(): boolean {
    return !!this.reason.trim() &&
      this.reason.length <= 1000;
  }

  protected open(action: Action): void {
    const s = this.state();
    const id = this.params().get('id');
    const session = this.auth.currentState();
    const dialog = this.dialog();

    if (
      s.kind !== 'ready' ||
      !id || !dialog ||
      this.confirmation ||
      !this.eligible(s.report)
    ) return;

    if (action === 'StartReview') {
      if (s.report.caseStatus !== 'Open') return;
      createStartReview(s.report);
    } else {
      if (
        s.report.caseStatus !== 'Reviewing' ||
        !this.validReason()
      ) return;

      createReportDecision(s.report, action, this.reason);
    }

    this.confirmation = {
      report: s.report,
      action,
      reason: action === 'StartReview' ? '' : this.reason.trim(),
      session,
      id,
    };

    this.dialogTitle.set(
      action === 'StartReview'
        ? 'Start report review?'
        : action === 'Resolved'
          ? 'Resolve this report?'
          : 'Dismiss this report?'
    );

    this.dialogVariant.set(
      action === 'StartReview' ? 'normal' : 'destructive'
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
      s.kind !== 'ready' ||
      s.report !== c.report ||
      !this.current(c.session, c.id) ||
      !this.eligible(c.report)
    ) {
      this.clear();
      return;
    }

    this.confirmation = undefined;
    this.pending.set(true);
    this.outcome.set('');

    const service = this.injector.get(AdminReportsService);

    const operation = c.action === 'StartReview'
      ? service.startReview(c.report).pipe(map(() => undefined))
      : service.decideReport(
          c.report, c.action, c.reason,
        ).pipe(map(() => undefined));

    this.write = operation
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          if (!this.current(c.session, c.id)) {
            this.clear();
            return;
          }

          this.dialog()?.close();
          this.pending.set(false);
          this.reason = '';

          this.outcome.set(
            c.action === 'StartReview'
              ? 'Report review started successfully.'
              : 'Report decision recorded successfully.'
          );

          // Mutations return result DTOs, not evidence details.
          // Never synthesize an updated report locally.
          this.readReport(c.session, c.id);
        },
        error: error => {
          if (!this.current(c.session, c.id)) {
            this.clear();
            return;
          }

          this.dialog()?.close();
          this.pending.set(false);
          this.loadedSession = undefined;
          this.reason = '';

          this.state.set({
            kind: 'error',
            error: normalizeHttpError(error),
            mutation: true,
          });
        },
      });
  }
}