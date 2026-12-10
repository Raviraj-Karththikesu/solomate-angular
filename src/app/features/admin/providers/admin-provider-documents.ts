import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnDestroy, effect, inject, input, signal, untracked } from '@angular/core';

import { API_CONFIG, buildApiUrl } from '../../../core/config/api.config';

/** A provider's private verification document, as administrators see it. */
export interface AdminProviderDocument {
  readonly documentId: string;
  readonly documentType: string;
  readonly expiresAt: string | null;
}

const TYPE_LABELS: Readonly<Record<string, string>> = {
  BUSINESS_REGISTRATION: 'Business registration'
};

/**
 * Verification documents on the provider review page. Files are private, so they are
 * read with the administrator session and opened from a temporary local link.
 */
@Component({
  selector: 'sm-admin-provider-documents',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sm-card" aria-labelledby="provider-documents-heading">
      <h2 id="provider-documents-heading">Verification documents</h2>
      @if (loading()) {
        <p role="status">Loading documents...</p>
      } @else if (failed()) {
        <p role="alert">Documents could not be loaded. <button type="button" class="link" (click)="load()">Try again</button></p>
      } @else if (documents().length === 0) {
        <p class="muted">The provider has not uploaded any documents.</p>
      } @else {
        <ul>
          @for (d of documents(); track d.documentId) {
            <li>
              <span>{{ label(d.documentType) }}@if (d.expiresAt) { <small> · expires {{ d.expiresAt | date:'dd MMM yyyy' }}</small> }</span>
              <button type="button" class="link" [disabled]="opening() === d.documentId" (click)="open(d)">
                {{ opening() === d.documentId ? 'Opening...' : 'Open document' }}
              </button>
            </li>
          }
        </ul>
      }
      @if (openError()) { <p role="alert">{{ openError() }}</p> }
    </section>`,
  styles: `
    :host { display: block; }
    ul { display: grid; gap: var(--sm-space-2, 8px); margin: 0; padding: 0; list-style: none; }
    li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; padding: 8px 0; border-block-end: 1px solid var(--sm-border); }
    .link { border: 0; background: none; padding: 0; color: var(--sm-action); font: inherit; text-decoration: underline; cursor: pointer; }
    .muted, small { color: var(--sm-text-secondary); }
  `
})
export class AdminProviderDocuments implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);

  readonly providerId = input.required<string>();

  protected readonly documents = signal<readonly AdminProviderDocument[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly opening = signal<string | null>(null);
  protected readonly openError = signal<string | null>(null);
  private readonly urls: string[] = [];

  constructor() {
    effect(() => {
      this.providerId();
      untracked(() => this.load());
    });
  }

  ngOnDestroy(): void {
    for (const url of this.urls) URL.revokeObjectURL(url);
  }

  protected load(): void {
    let url: string;
    try {
      url = this.url();
    } catch {
      this.loading.set(false);
      this.failed.set(true);
      return;
    }

    this.loading.set(true);
    this.failed.set(false);
    this.http.get<readonly AdminProviderDocument[]>(url).subscribe({
      next: list => {
        this.documents.set(list);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      }
    });
  }

  protected label(type: string): string {
    return TYPE_LABELS[type] ?? type.replace(/_/g, ' ').toLowerCase();
  }

  protected open(document: AdminProviderDocument): void {
    this.opening.set(document.documentId);
    this.openError.set(null);
    this.http.get(`${this.url()}/${encodeURIComponent(document.documentId)}`, { responseType: 'blob' }).subscribe({
      next: blob => {
        this.opening.set(null);
        const url = URL.createObjectURL(blob);
        this.urls.push(url);
        const opened = window.open(url, '_blank', 'noopener');
        if (!opened) {
          const link = window.document.createElement('a');
          link.href = url;
          link.download = `${document.documentType.toLowerCase()}-${document.documentId.slice(0, 8)}`;
          link.click();
        }
      },
      error: () => {
        this.opening.set(null);
        this.openError.set('The document could not be opened.');
      }
    });
  }

  private url(): string {
    return buildApiUrl(this.config, 'v1', 'admin', 'provider-profiles', this.providerId(), 'documents');
  }
}
