import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';

import type { ProviderProfile } from '../../models/provider-profile.model';
import { ProviderProfileService } from '../../services/provider-profile.service';
import {
  PROVIDER_DOCUMENT_CONTENT_TYPES,
  PROVIDER_DOCUMENT_MAX_BYTES,
  PROVIDER_DOCUMENT_TYPES,
  type ProviderDocument,
  ProviderDocumentService
} from '../../services/provider-document.service';

type LoadState = 'loading' | 'ready' | 'no-profile' | 'error';

/**
 * Business verification evidence. Files are private: only administrators reviewing
 * the business can open them. Upload is open while the profile is a draft or the
 * administrator asked for changes; after that the list is read-only.
 */
@Component({
  selector: 'app-provider-verification',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './verification.html',
  styleUrl: './verification.scss'
})
export class ProviderVerification implements OnInit {
  private readonly profiles = inject(ProviderProfileService);
  private readonly documents = inject(ProviderDocumentService);

  readonly evidenceTypes = PROVIDER_DOCUMENT_TYPES;
  readonly accept = PROVIDER_DOCUMENT_CONTENT_TYPES.join(',');

  readonly state = signal<LoadState>('loading');
  readonly profile = signal<ProviderProfile | null>(null);
  readonly uploaded = signal<readonly ProviderDocument[]>([]);
  readonly uploadingType = signal<string | null>(null);
  readonly message = signal<{ tone: 'good' | 'bad'; text: string } | null>(null);

  readonly canUpload = computed(() => {
    const status = this.profile()?.status;
    return status === 'Draft' || status === 'ChangesRequested';
  });

  readonly stage = computed((): 1 | 2 | 3 => {
    const status = this.profile()?.status;
    if (status === 'PendingReview' || status === 'Approved') return 3;
    return this.uploaded().length > 0 ? 3 : 2;
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.state.set('loading');
    this.profiles.getOwnProfile().subscribe({
      next: profile => {
        this.profile.set(profile);
        this.documents.list().subscribe({
          next: list => {
            this.uploaded.set(list);
            this.state.set('ready');
          },
          error: () => this.state.set('error')
        });
      },
      error: (error: unknown) => {
        this.state.set(error instanceof HttpErrorResponse && error.status === 404 ? 'no-profile' : 'error');
      }
    });
  }

  countFor(type: string): number {
    return this.uploaded().filter(d => d.documentType === type).length;
  }

  onFile(event: Event, type: string): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const profile = this.profile();
    if (!file || !profile || !this.canUpload()) return;

    if (!(PROVIDER_DOCUMENT_CONTENT_TYPES as readonly string[]).includes(file.type)) {
      this.message.set({ tone: 'bad', text: 'Please upload a PDF or PNG file.' });
      return;
    }
    if (file.size > PROVIDER_DOCUMENT_MAX_BYTES) {
      this.message.set({ tone: 'bad', text: 'Files can be up to 10 MB.' });
      return;
    }

    this.uploadingType.set(type);
    this.message.set(null);
    this.documents.upload(type, file, profile.version).subscribe({
      next: result => {
        this.uploadingType.set(null);
        this.uploaded.update(list => [...list, result.document]);
        this.profile.update(p => (p ? { ...p, version: result.profileVersion } : p));
        this.message.set({ tone: 'good', text: `${file.name} was uploaded. Submit your business profile for review when you are ready.` });
      },
      error: (error: unknown) => {
        this.uploadingType.set(null);
        this.message.set({ tone: 'bad', text: this.describe(error) });
        if (error instanceof HttpErrorResponse && error.status === 409) {
          this.profiles.getOwnProfile().subscribe({ next: p => this.profile.set(p), error: () => undefined });
        }
      }
    });
  }

  private describe(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 409) return 'Your profile changed in the meantime. The page was refreshed; please try again.';
      if (error.status === 413) return 'That file is too large.';
      if (error.status === 415) return 'That file type is not allowed. Use PDF or PNG.';
      if (error.status === 503) return 'Document upload is not available right now. Please try again later.';
    }
    return 'The document could not be uploaded. Please try again.';
  }
}
