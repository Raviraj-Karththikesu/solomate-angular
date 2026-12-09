import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { API_CONFIG, buildApiUrl } from '../../core/config/api.config';
import { ROLES } from '../../core/models/auth.models';
import { ForgotPasswordPage } from './forgot-password-page';

describe('ForgotPasswordPage', () => {
  let fixture: ComponentFixture<ForgotPasswordPage>;
  let page: ForgotPasswordPage;
  let http: HttpTestingController;
  const url = (op: string) => buildApiUrl(TestBed.inject(API_CONFIG), 'auth', op);
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ForgotPasswordPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: API_CONFIG, useValue: { baseUrl: 'https://localhost:7120/api' } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { data: { portal: ROLES.provider } } },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ForgotPasswordPage);
    page = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('sends code, checks it, saves the new password, then offers provider sign-in', async () => {
    page.email = ' owner@example.com ';
    const sending = page.sendCode();
    const forgot = http.expectOne(url('forgot-password'));
    expect(forgot.request.body).toEqual({ email: 'owner@example.com' });
    forgot.flush({ challengeId: 'c1', expiresAt: '', resendAvailableAt: '' });
    await sending;
    await settle();
    expect(page.step()).toBe('code');
    expect(text()).toContain('Enter the code');

    page.code = '123456';
    const verifying = page.verifyCode();
    const verify = http.expectOne(url('verify-recovery-otp'));
    expect(verify.request.body).toEqual({ challengeId: 'c1', code: '123456' });
    verify.flush({ resetToken: 'tok', expiresAt: '' });
    await verifying;
    expect(page.step()).toBe('password');

    page.password = 'NewPass#2026';
    page.confirm = 'NewPass#2026';
    const saving = page.resetPassword();
    const reset = http.expectOne(url('reset-password'));
    expect(reset.request.body).toEqual({
      resetToken: 'tok',
      newPassword: 'NewPass#2026',
      confirmPassword: 'NewPass#2026',
    });
    reset.flush(null, { status: 204, statusText: 'No Content' });
    await saving;
    await settle();

    expect(page.step()).toBe('done');
    expect(text()).toContain('Password changed');
    expect(
      fixture.nativeElement.querySelector('a[href="/service-provider/login"]'),
    ).not.toBeNull();
  });

  it('checks input before calling the server', async () => {
    page.email = 'not-an-email';
    await page.sendCode();
    expect(page.error()).toBe('Enter a valid email.');
    http.expectNone(url('forgot-password'));
  });

  it('explains a wrong or expired code and stays on the code step', async () => {
    page.email = 'owner@example.com';
    const sending = page.sendCode();
    http.expectOne(url('forgot-password')).flush({ challengeId: 'c1' });
    await sending;

    page.code = '000000';
    const verifying = page.verifyCode();
    http
      .expectOne(url('verify-recovery-otp'))
      .flush({ title: 'Bad' }, { status: 400, statusText: 'Bad Request' });
    await verifying;

    expect(page.step()).toBe('code');
    expect(page.error()).toContain('wrong or has expired');
  });

  it('refuses mismatched passwords without calling the server', async () => {
    page.email = 'owner@example.com';
    const sending = page.sendCode();
    http.expectOne(url('forgot-password')).flush({ challengeId: 'c1' });
    await sending;
    page.code = '123456';
    const verifying = page.verifyCode();
    http.expectOne(url('verify-recovery-otp')).flush({ resetToken: 'tok' });
    await verifying;

    page.password = 'NewPass#2026';
    page.confirm = 'Other#2026';
    await page.resetPassword();
    expect(page.error()).toBe('Passwords do not match.');
    http.expectNone(url('reset-password'));
  });
});
