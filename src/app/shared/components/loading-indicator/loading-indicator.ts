import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'sm-loading-indicator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span
    role="status"
    aria-atomic="true"
    [class.sm-state]="presentation() === 'section'"
    [class.sm-state--loading]="presentation() === 'section'"
  >
    <span class="indicator">
      <span class="spinner" aria-hidden="true"></span>{{ text().trim() || 'Loading…' }}
    </span>
  </span>`,
  styleUrl: './loading-indicator.scss',
})
export class LoadingIndicator {
  readonly text = input('Loading…');
  readonly presentation = input<'inline' | 'section'>('inline');
}
