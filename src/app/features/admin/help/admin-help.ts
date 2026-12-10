import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { Button } from '../../../shared/directives/button';
import {
  AdminHelpService,
  type AdminHelpDetail,
  type AdminHelpRequest,
  type AdminHelpState
} from './admin-help.service';

/** A request still looking for a helper after this long is flagged. */
export const WAITING_TOO_LONG_MS = 5 * 60 * 1000;
const REFRESH_MS = 15_000;

/**
 * Read-only Help Me monitor: travelers' help requests, newest first, refreshed
 * every 15 seconds. Admin cannot change a request here; the requester and
 * helper pages link to User Management, where an account can be suspended.
 */
@Component({
  selector: 'sm-admin-help',
  imports: [FormsModule, RouterLink, DatePipe, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './admin-help.scss',
  template: `
<section class="sm-stack">
  <header class="sm-section-header">
    <h1 class="sm-section-heading">Help Me Monitor</h1>
    <p class="sm-secondary-text">
      Travelers' help requests, refreshed every 15 seconds. Requests still searching
      for a helper after 5 minutes are highlighted.
    </p>
  </header>

  <section class="sm-card filters" aria-label="Help request filters">
    <label class="field">
      <span>Show</span>
      <select id="help-state" name="state" [(ngModel)]="state" (ngModelChange)="load()">
        <option value="active">Active requests</option>
        <option value="closed">Completed or cancelled</option>
        <option value="all">All requests</option>
      </select>
    </label>
    <button smButton="outline" type="button" (click)="load()">Refresh now</button>
  </section>

  <section class="sm-card" aria-label="Help requests">
    @if (loadError()) {
      <p class="error" role="alert">{{ loadError() }}</p>
    } @else if (loading() && requests().length === 0) {
      <p>Loading help requests...</p>
    } @else if (requests().length === 0) {
      <p id="help-empty">{{ state === 'active' ? 'No active help requests right now.' : 'No help requests match.' }}</p>
    } @else {
      <p class="sm-secondary-text">{{ total() }} request{{ total() === 1 ? '' : 's' }}</p>
      <ul class="help-list">
        @for (item of requests(); track item.requestId) {
          <li class="help" [class.late]="waitingTooLong(item)" [class.urgent]="isUrgent(item)">
            <button type="button" class="help-main" (click)="open(item)">
              <strong>{{ label(item.category) }}</strong>
              <span class="badge" [class.badge-urgent]="isUrgent(item)">{{ label(item.urgency) }}</span>
              <span class="badge status">{{ statusText(item) }}</span>
              @if (waitingTooLong(item)) {
                <span class="badge badge-late">No helper yet</span>
              }
              <span class="sm-secondary-text line">
                {{ item.requester.name }} · {{ item.createdAt | date: 'd MMM, HH:mm' }}
                @if (item.locationLabel) { · {{ item.locationLabel }} }
              </span>
              <span class="sm-secondary-text line">
                @if (item.helper) { Helper: {{ item.helper.name }} } @else { Round {{ item.matchingRound }} · {{ item.pendingOffers }} offer{{ item.pendingOffers === 1 ? '' : 's' }} waiting }
              </span>
            </button>
          </li>
        }
      </ul>
    }
  </section>

  @if (selected(); as detail) {
    <section class="sm-card detail" aria-label="Help request details" id="help-detail">
      <div class="detail-head">
        <h2>{{ label(detail.request.category) }} · {{ statusText(detail.request) }}</h2>
        <button smButton="outline" type="button" (click)="selected.set(null)">Close</button>
      </div>
      <p>{{ detail.request.details }}</p>
      <dl class="facts">
        <dt>Requester</dt>
        <dd><a [routerLink]="['/admin/users', detail.request.requester.userId]">{{ detail.request.requester.name }}</a></dd>
        <dt>Helper</dt>
        <dd>
          @if (detail.request.helper; as helper) {
            <a [routerLink]="['/admin/users', helper.userId]">{{ helper.name }}</a>
          } @else { Not assigned yet }
        </dd>
        <dt>Urgency</dt><dd>{{ label(detail.request.urgency) }}</dd>
        <dt>Asked</dt><dd>{{ detail.request.createdAt | date: 'd MMM y, HH:mm' }}</dd>
        @if (detail.request.locationLabel) {
          <dt>Location</dt><dd>{{ detail.request.locationLabel }}</dd>
        }
        @if (mapLink(detail.request); as link) {
          <dt>Live location</dt><dd><a [href]="link" target="_blank" rel="noopener">Open in Google Maps</a></dd>
        }
      </dl>

      <h3>Timeline</h3>
      @if (detail.events.length === 0) {
        <p class="sm-secondary-text">No status changes recorded yet.</p>
      } @else {
        <ol class="timeline">
          @for (event of detail.events; track $index) {
            <li>
              <span>{{ event.occurredAt | date: 'HH:mm:ss' }}</span>
              <strong>{{ label(event.action) }}</strong> → {{ label(event.status) }}
              @if (event.reason) { <span class="sm-secondary-text">({{ event.reason }})</span> }
            </li>
          }
        </ol>
      }

      <h3>Helpers asked</h3>
      @if (detail.offers.length === 0) {
        <p class="sm-secondary-text">No helper has been asked yet.</p>
      } @else {
        <ul class="offers">
          @for (offer of detail.offers; track $index) {
            <li>
              <a [routerLink]="['/admin/users', offer.helper.userId]">{{ offer.helper.name }}</a>
              · round {{ offer.matchingRound }} · {{ label(offer.status) }}
            </li>
          }
        </ul>
      }
    </section>
  }
</section>
`
})
export class AdminHelp implements OnInit {
  private readonly service = inject(AdminHelpService);
  private readonly destroyRef = inject(DestroyRef);

  protected state: AdminHelpState = 'active';
  protected readonly requests = signal<readonly AdminHelpRequest[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly selected = signal<AdminHelpDetail | null>(null);
  /** The time "waiting too long" is measured against; updated on every refresh. */
  protected readonly now = signal(Date.now());

  ngOnInit(): void {
    this.load();
    const timer = setInterval(() => this.load(true), REFRESH_MS);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  protected load(quiet = false): void {
    if (!quiet) {
      this.loading.set(true);
    }
    this.service.list(this.state).subscribe({
      next: page => {
        this.requests.set(page.items);
        this.total.set(page.totalCount);
        this.now.set(Date.now());
        this.loading.set(false);
        this.loadError.set(null);
        const open = this.selected();
        if (open) {
          this.refreshDetail(open.request.requestId);
        }
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set('Help requests could not be loaded.');
      }
    });
  }

  protected open(item: AdminHelpRequest): void {
    this.refreshDetail(item.requestId);
  }

  private refreshDetail(id: string): void {
    this.service.get(id).subscribe({
      next: detail => this.selected.set(detail),
      error: () => this.selected.set(null)
    });
  }

  protected waitingTooLong(item: AdminHelpRequest): boolean {
    return (
      item.isActive &&
      item.helper === null &&
      this.now() - new Date(item.createdAt).getTime() > WAITING_TOO_LONG_MS
    );
  }

  protected isUrgent(item: AdminHelpRequest): boolean {
    return /urgent|emergency|high|critical/i.test(item.urgency);
  }

  protected statusText(item: AdminHelpRequest): string {
    return this.label(item.status);
  }

  /** "WaitingAcceptance" / "MEDICAL_HELP" → "Waiting acceptance" / "Medical help". */
  protected label(code: string): string {
    const words = code
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[_.-]+/g, ' ')
      .trim()
      .toLowerCase();

    return words.charAt(0).toUpperCase() + words.slice(1);
  }

  protected mapLink(item: AdminHelpRequest): string | null {
    return item.latitude !== null && item.longitude !== null
      ? `https://www.google.com/maps?q=${item.latitude},${item.longitude}`
      : null;
  }
}
