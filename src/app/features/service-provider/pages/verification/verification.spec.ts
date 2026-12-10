import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';

import { API_CONFIG } from '../../../../core/config/api.config';
import { ProviderVerification } from './verification';

const API = 'https://api.example.test/api';

describe('ProviderVerification', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProviderVerification],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_CONFIG, useValue: { baseUrl: API } }
      ]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function render(status: string, documents: unknown[] = []) {
    const fixture = TestBed.createComponent(ProviderVerification);
    fixture.detectChanges();
    http.expectOne(r => r.url.endsWith('/v1/provider/me')).flush({
      data: { providerId: 'p1', businessName: 'Kandy Tours', status, version: 'AAAA' }, success: true
    });
    http.expectOne(`${API}/v1/provider/documents`).flush(documents);
    fixture.detectChanges();
    return fixture;
  }

  it('renders the verification sections', () => {
    const root = render('Draft').nativeElement as HTMLElement;
    expect(root.querySelector('h1')?.textContent).toContain('Business Verification');
    expect(root.textContent).toContain('Application status');
    expect(root.textContent).toContain('Before submission');
    expect(root.querySelector('[aria-current="step"]')?.textContent).toContain('Evidence');
  });

  it('lets a draft profile upload a business registration document', () => {
    const fixture = render('Draft');
    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).not.toBeNull();

    const file = new File(['%PDF-1.4'], 'registration.pdf', { type: 'application/pdf' });
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));

    const upload = http.expectOne(`${API}/v1/provider/documents`);
    expect(upload.request.method).toBe('POST');
    const body = upload.request.body as FormData;
    expect(body.get('documentType')).toBe('BUSINESS_REGISTRATION');
    expect(body.get('expectedVersion')).toBe('AAAA');
    upload.flush({
      document: { documentId: 'd1', providerId: 'p1', documentType: 'BUSINESS_REGISTRATION', expiresAt: null },
      profileVersion: 'BBBB'
    });
    fixture.detectChanges();

    expect(root.textContent).toContain('Uploaded (1)');
    expect(root.textContent).toContain('registration.pdf was uploaded');
  });

  it('rejects other file types before uploading', () => {
    const fixture = render('ChangesRequested');
    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'note.txt', { type: 'text/plain' })] });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(root.textContent).toContain('Please upload a PDF or PNG file.');
  });

  it('is read-only once the profile is approved', () => {
    const root = render('Approved', [
      { documentId: 'd1', providerId: 'p1', documentType: 'BUSINESS_REGISTRATION', expiresAt: null }
    ]).nativeElement as HTMLElement;

    expect(root.querySelector('input[type="file"]')).toBeNull();
    expect(root.textContent).toContain('Uploaded (1)');
    expect(root.querySelector('.back-link')).not.toBeNull();
  });
});
