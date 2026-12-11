import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_CONFIG } from '../../core/config/api.config';
import { VerifyEmailPanel } from './verify-email-panel';

describe('VerifyEmailPanel', () => {
  const base = 'https://api.example.test/api';

  function setup() {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_CONFIG, useValue: { baseUrl: base } },
      ],
    });
    const fixture = TestBed.createComponent(VerifyEmailPanel);
    fixture.componentRef.setInput('email', 'owner@example.test');
    fixture.detectChanges();
    return { fixture, http: TestBed.inject(HttpTestingController) };
  }

  it('sends the email again, then verifies the code', async () => {
    const { fixture, http } = setup();
    let verified = 0;
    fixture.componentInstance.verified.subscribe(() => verified++);
    const sending = fixture.componentInstance.send();
    const resend = http.expectOne(`${base}/auth/resend-verification`);
    expect(resend.request.body).toEqual({ email: 'owner@example.test' });
    resend.flush({ challengeId: 'c1', usesEmailLink: false });
    await sending;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#verify-code')).not.toBeNull();

    fixture.componentInstance.code = '123456';
    const verifying = fixture.componentInstance.verify();
    const verify = http.expectOne(`${base}/auth/verify-email`);
    expect(verify.request.body).toEqual({ challengeId: 'c1', code: '123456' });
    verify.flush(null);
    await verifying;
    expect(verified).toBe(1);
  });

  it('explains a wrong code and does not report success', async () => {
    const { fixture, http } = setup();
    const sending = fixture.componentInstance.send();
    http.expectOne(`${base}/auth/resend-verification`).flush({ challengeId: 'c1' });
    await sending;
    fixture.componentInstance.code = '000000';
    const verifying = fixture.componentInstance.verify();
    http.expectOne(`${base}/auth/verify-email`).flush({}, { status: 400, statusText: 'Bad' });
    await verifying;
    expect(fixture.componentInstance.error()).toContain('wrong or has expired');
  });
});
