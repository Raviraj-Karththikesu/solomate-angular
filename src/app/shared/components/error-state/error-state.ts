import { HttpErrorResponse } from '@angular/common/http';
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { normalizeHttpError, type CommonHttpError } from '../../../core/services/http-error';
import { Button } from '../../directives/button';

@Component({
  selector: 'sm-error-state',
  imports: [Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="sm-state sm-state--error">
    <p role="alert" aria-atomic="true">{{ message() }}</p>
    @if (retryEnabled()) {
      <button smButton="outline" (click)="retry.emit()">{{ retryLabel() }}</button>
    }
  </div>`,
})
export class ErrorState {
  readonly error = input<CommonHttpError | HttpErrorResponse | null>(null);
  readonly retryEnabled = input(false, { transform: booleanAttribute });
  readonly retryLabel = input('Try again');
  readonly retry = output<void>();

  protected readonly message = computed(() => {
    const error = this.error();
    // Reapply the public-copy allowlist even for structurally typed error objects.
    const normalized = normalizeHttpError(
      error && !(error instanceof HttpErrorResponse) && typeof error.status === 'number'
        ? new HttpErrorResponse({ status: error.status, error })
        : error,
    );
    return normalized.detail ?? normalized.title;
  });
}
