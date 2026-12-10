import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API_CONFIG, buildApiUrl } from '../../../core/config/api.config';

/** A private verification document the provider uploaded (never public). */
export interface ProviderDocument {
  readonly documentId: string;
  readonly providerId: string;
  readonly documentType: string;
  readonly expiresAt: string | null;
}

export interface ProviderDocumentUploadResult {
  readonly document: ProviderDocument;
  readonly profileVersion: string;
}

/** Document types the server accepts, with the label shown to the provider. */
export const PROVIDER_DOCUMENT_TYPES = [
  {
    type: 'BUSINESS_REGISTRATION',
    title: 'Business registration',
    description: 'Business registration certificate, trade licence or similar proof that your business exists.'
  }
] as const;

export const PROVIDER_DOCUMENT_CONTENT_TYPES = ['application/pdf', 'image/png'] as const;
export const PROVIDER_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

/** Verification documents. Uploading is allowed while the profile is Draft or Changes requested. */
@Injectable({ providedIn: 'root' })
export class ProviderDocumentService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);

  list(): Observable<readonly ProviderDocument[]> {
    return this.http.get<readonly ProviderDocument[]>(buildApiUrl(this.config, 'v1', 'provider', 'documents'));
  }

  upload(documentType: string, file: File, expectedProfileVersion: string): Observable<ProviderDocumentUploadResult> {
    const form = new FormData();
    form.append('documentType', documentType);
    form.append('expectedVersion', expectedProfileVersion);
    form.append('file', file, file.name);
    return this.http.post<ProviderDocumentUploadResult>(
      buildApiUrl(this.config, 'v1', 'provider', 'documents'), form);
  }
}
