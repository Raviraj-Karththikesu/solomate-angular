import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { normalizeHttpError } from '../../../core/services/http-error';
import { ErrorState } from './error-state';

describe('ErrorState', () => {
  it.each([
    new Error('private stack'),
    { status: 500, title: 'private stack', detail: 'private stack' },
    new HttpErrorResponse({
      status: 500,
      error: { title: 'private stack', detail: 'private stack' },
    }),
  ])('redacts unreviewed messages and provides an alert', (error) => {
    const fixture = TestBed.createComponent(ErrorState);
    fixture.componentRef.setInput('error', error);
    fixture.detectChanges();
    const alert: HTMLElement = fixture.nativeElement.querySelector('[role=alert]');
    expect(alert.textContent.trim()).toBeTruthy();
    expect(alert.textContent).not.toContain('private');
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
  });
  it('displays normalized public copy and emits retry only on request', () => {
    const fixture = TestBed.createComponent(ErrorState);
    fixture.componentRef.setInput(
      'error',
      normalizeHttpError(new HttpErrorResponse({ status: 429 })),
    );
    fixture.componentRef.setInput('retryEnabled', true);
    fixture.componentRef.setInput('retryLabel', 'Retry download');
    const retry = vi.fn();
    fixture.componentInstance.retry.subscribe(retry);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Too many requests');
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(button.textContent.trim()).toBe('Retry download');
    expect(retry).not.toHaveBeenCalled();
    button.click();
    expect(retry).toHaveBeenCalledOnce();
  });
});
