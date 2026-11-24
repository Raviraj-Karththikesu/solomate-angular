import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type BadgeVariant = 'success' | 'warning' | 'danger' | 'information' | 'neutral';

@Component({
  selector: 'sm-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span
    class="sm-badge"
    [class.sm-badge--success]="variant() === 'success'"
    [class.sm-badge--warning]="variant() === 'warning'"
    [class.sm-badge--error]="variant() === 'danger'"
    [class.sm-badge--info]="variant() === 'information'"
    >{{ text() }}</span
  >`,
})
export class StatusBadge {
  readonly text = input.required<string>();
  readonly variant = input<BadgeVariant>('neutral');
}
